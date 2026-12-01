// @ts-check

/**
 * @file Pruebas del Libro de Reclamaciones: validación de la hoja, días hábiles
 * de Perú, correo (MIME y SMTP contra un servidor falso) y la API completa con
 * SQLite en memoria en lugar de Cloudflare D1.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeD1 } from "./helpers/fake-d1.js";

import { addBusinessDays, businessDaysUntil, easterSunday, isBusinessDay, peruHolidays } from "../js/domain/business-days.js";
import { complaintNumber, complaintText, parseAmount, responseDueDate, validateComplaint } from "../js/domain/complaint.js";
import { buildMessage, dotStuff, encodeHeader, isSafeAddress, mailboxHeader } from "../server/mail/mime.js";
import { sendOverStream, SmtpError } from "../server/mail/smtp-client.js";
import { createComplaint, listForAdmin, respondComplaint } from "../server/complaints/complaint-api.js";
import { TRACE_KEEP_DAYS, countRecent, insertComplaint, listComplaints } from "../server/complaints/complaint-db.js";
import { bearerToken } from "../server/admin-auth.js";
import { deadlineStatus } from "../js/admin/ui/complaints-dialog.js";

/** Hoja válida de ejemplo. */
const VALID = {
  consumerName: "  Ana   Quispe Rojas ",
  docType: "dni",
  docNumber: "45 678 912",
  address: "Av. Riva Agüero 123, El Agustino",
  phone: "+51 987 654 321",
  email: "Ana@Example.com",
  isMinor: false,
  itemType: "producto",
  amount: "39,90",
  itemDescription: "Shampoo sin sulfatos 400 ml",
  orderRef: "Pedido del 20/11",
  kind: "reclamo",
  detail: "El frasco llegó abierto y con la mitad del contenido.",
  request: "Cambio del producto.",
  responseChannel: "correo",
  accepted: true,
};

/* ------------------------------- Validación ------------------------------- */

test("una hoja válida se normaliza", () => {
  const result = validateComplaint(VALID);
  assert.ok(result.ok);
  assert.equal(result.value.consumerName, "Ana Quispe Rojas");
  assert.equal(result.value.docType, "DNI");
  assert.equal(result.value.docNumber, "45678912");
  assert.equal(result.value.email, "ana@example.com");
  assert.equal(result.value.amount, 3990);
});

test("los errores se indican por campo", () => {
  const result = validateComplaint({ ...VALID, docNumber: "123", email: "x", kind: "otro", accepted: false, isMinor: true, guardianName: "" });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.deepEqual(Object.keys(result.errors).sort(), ["accepted", "docNumber", "email", "guardianName", "kind"]);
  }
  const tooLong = validateComplaint({ ...VALID, detail: "x".repeat(3001) });
  assert.equal(tooLong.ok, false);
});

test("parseAmount entiende los formatos de soles más comunes", () => {
  assert.equal(parseAmount(""), null);
  assert.equal(parseAmount("S/ 30"), 3000);
  assert.equal(parseAmount("1.200,50"), 120050);
  assert.equal(parseAmount("1,200.5"), 120050);
  assert.equal(parseAmount("12.9"), 1290);
  assert.equal(parseAmount("doce"), undefined);
});

/* ------------------------------ Días hábiles ------------------------------ */

test("Semana Santa y feriados fijos", () => {
  assert.equal(easterSunday(2026), "2026-04-05");
  assert.equal(easterSunday(2027), "2027-03-28");
  const holidays = peruHolidays(2026);
  assert.ok(holidays.has("2026-04-02") && holidays.has("2026-04-03"), "Jueves y Viernes Santo");
  assert.equal(holidays.size, 16);
  assert.equal(isBusinessDay("2026-12-08"), false);
  assert.equal(isBusinessDay("2026-11-28"), false, "sábado");
  assert.equal(isBusinessDay("2026-11-30"), true);
});

test("el plazo de 15 días hábiles salta fines de semana y feriados", () => {
  // Registrada el domingo 29/11/2026: cuenta desde el lunes 30; 8 y 9 de diciembre son feriados.
  assert.equal(addBusinessDays("2026-11-29", 15), "2026-12-22");
  assert.equal(responseDueDate("2026-11-29T18:58:00.000Z"), "2026-12-22");
  // A las 23:30 de Lima ya es otro día en UTC: manda la fecha de Lima.
  assert.equal(responseDueDate("2026-11-28T04:30:00.000Z"), addBusinessDays("2026-11-27", 15));
  assert.equal(businessDaysUntil("2026-12-21", "2026-12-22"), 1);
  assert.equal(businessDaysUntil("2026-12-22", "2026-12-22"), 0);
  assert.equal(businessDaysUntil("2026-12-24", "2026-12-22"), -2);
});

test("el estado del plazo en el panel", () => {
  const base = /** @type {any} */ ({ response: null, respondedAt: null, dueDate: "2026-12-22" });
  assert.equal(deadlineStatus(base, "2026-12-01").tone, "ok");
  assert.equal(deadlineStatus(base, "2026-12-18").tone, "soon");
  assert.match(deadlineStatus(base, "2026-12-23").label, /Vencida/);
  assert.equal(deadlineStatus({ ...base, response: "Listo", respondedAt: "2026-12-02T15:00:00Z" }, "2026-12-23").tone, "done");
});

test("número correlativo con el año de Lima", () => {
  assert.equal(complaintNumber(12, "2026-11-29T18:00:00Z"), "000012-2026");
  assert.equal(complaintNumber(1, "2027-01-01T03:00:00Z"), "000001-2026", "aún es 31 de diciembre en Lima");
});

/* --------------------------------- Correo --------------------------------- */

test("MIME: cabeceras codificadas, cuerpo base64 y sin inyección de cabeceras", () => {
  assert.equal(encodeHeader("Hola"), "Hola");
  assert.equal(encodeHeader("Reclamación"), `=?UTF-8?B?${Buffer.from("Reclamación").toString("base64")}?=`);
  // Un asunto largo se reparte en varias palabras codificadas de 75 caracteres como mucho,
  // sin partir ningún carácter, y al unirlas se recupera el texto.
  const subject = "Reclamo N.° 000012-2026: responde antes del 21 de diciembre de 2026 — año nuevo 🎁";
  const words = encodeHeader(subject).split("\r\n ");
  assert.ok(words.length > 1);
  assert.ok(words.every((word) => word.length <= 75 && /^=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$/.test(word)));
  assert.equal(words.map((word) => Buffer.from(word.slice(10, -2), "base64").toString("utf8")).join(""), subject);
  // Ninguna línea de la cabecera pasa de 76 caracteres (la primera lleva delante "Subject: ").
  const subjectLines = `Subject: ${encodeHeader(subject)}`.split("\r\n");
  assert.ok(subjectLines.every((line) => line.length <= 76), subjectLines.map((line) => line.length).join(","));
  // Remitente: el nombre con tildes va codificado; uno en ASCII, entre comillas (una coma no parte la dirección);
  // y si la dirección no cabe en la línea, se pliega a la siguiente.
  assert.equal(mailboxHeader("From", "Núa", "a@b.pe"), `From: =?UTF-8?B?${Buffer.from("Núa").toString("base64")}?= <a@b.pe>`);
  assert.equal(mailboxHeader("From", 'Nua "Lima", S.A.C.', "a@b.pe"), 'From: "Nua \\"Lima\\", S.A.C." <a@b.pe>');
  assert.equal(mailboxHeader("From", "Nua\r\nBcc: x@y.z", "a@b.pe").includes("\r\nBcc"), false);
  const folded = mailboxHeader("From", "Núa · Libro de Reclamaciones", "nuaperu.oficial@gmail.com");
  assert.match(folded, /\?=\r\n <nuaperu\.oficial@gmail\.com>$/);
  assert.ok(folded.split("\r\n").every((line) => line.length <= 76), folded);

  const message = buildMessage({ from: "a@b.pe", fromName: "Núa", to: ["c@d.pe"], subject: "Hoja\r\nBcc: x@y.z", text: "Línea 1\nLínea 2" }, new Date("2026-11-29T18:00:00Z"), "<1@b.pe>");
  assert.match(message, /^From: =\?UTF-8\?B\?.+\?= <a@b\.pe>\r\n/);
  assert.equal(message.includes("\r\nBcc:"), false);
  const body = message.split("\r\n\r\n")[1].replace(/\r\n/g, "");
  assert.equal(Buffer.from(body, "base64").toString("utf8"), "Línea 1\r\nLínea 2");
  assert.equal(isSafeAddress("x@y.pe>\r\nBcc: z@w.pe"), false);
  assert.throws(() => buildMessage({ from: "a@b.pe", fromName: "N", to: ["mal\r\n@x.pe"], subject: "s", text: "t" }, new Date(), "<1@b>"));
  assert.equal(dotStuff(".a\r\n.b\r\nc"), "..a\r\n..b\r\nc");
});

/**
 * Servidor SMTP falso sobre flujos web: responde según un guion y guarda lo recibido.
 * @param {(command: string) => string | null} reply  Respuesta para cada línea recibida.
 * @returns {{ stream: { readable: ReadableStream<Uint8Array>, writable: WritableStream<Uint8Array> }, received: string[] }}
 */
function fakeSmtp(reply) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  /** @type {ReadableStreamDefaultController<Uint8Array>} */
  let controller;
  const readable = new ReadableStream({ start(c) { controller = c; controller.enqueue(encoder.encode("220 prueba ESMTP\r\n")); } });
  /** @type {string[]} */
  const received = [];
  let buffer = "";
  let inData = false;
  const writable = new WritableStream({
    write(chunk) {
      buffer += decoder.decode(chunk, { stream: true });
      for (;;) {
        if (inData) {
          const end = buffer.indexOf("\r\n.\r\n");
          if (end === -1) {
            return;
          }
          received.push(`DATA:${buffer.slice(0, end)}`);
          buffer = buffer.slice(end + 5);
          inData = false;
          controller.enqueue(encoder.encode("250 2.0.0 aceptado\r\n"));
          continue;
        }
        const newline = buffer.indexOf("\r\n");
        if (newline === -1) {
          return;
        }
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 2);
        received.push(line);
        if (line === "DATA") {
          inData = true;
        }
        const answer = reply(line);
        if (answer !== null) {
          controller.enqueue(encoder.encode(answer));
        }
      }
    },
  });
  return { stream: { readable, writable }, received };
}

/** @param {string} line */
function happyServer(line) {
  if (line.startsWith("EHLO")) {
    return "250-prueba\r\n250-AUTH LOGIN PLAIN\r\n250 8BITMIME\r\n";
  }
  if (line === "AUTH LOGIN") {
    return "334 VXNlcm5hbWU6\r\n";
  }
  if (line === Buffer.from("tienda@gmail.com").toString("base64")) {
    return "334 UGFzc3dvcmQ6\r\n";
  }
  if (line === Buffer.from("clave app").toString("base64")) {
    return "235 2.7.0 aceptado\r\n";
  }
  if (line === "DATA") {
    return "354 adelante\r\n";
  }
  if (line === "QUIT") {
    return "221 adiós\r\n";
  }
  return "250 ok\r\n";
}

test("SMTP: conversación completa con autenticación y respuestas multilínea", async () => {
  const { stream, received } = fakeSmtp(happyServer);
  await sendOverStream(stream, { user: "tienda@gmail.com", pass: "clave app" }, "tienda@gmail.com", ["ana@example.com", "dueño@x.pe"], "Subject: x\r\n\r\n.cuerpo");
  assert.deepEqual(received.slice(0, 2), ["EHLO nua-oficial.pages.dev", "AUTH LOGIN"]);
  assert.ok(received.includes("MAIL FROM:<tienda@gmail.com>"));
  assert.ok(received.includes("RCPT TO:<ana@example.com>"));
  assert.ok(received.includes("DATA:Subject: x\r\n\r\n..cuerpo"), "punto duplicado al inicio de línea");
});

test("SMTP: una clave rechazada da un error claro", async () => {
  const { stream } = fakeSmtp((line) => (line === Buffer.from("clave app").toString("base64") ? "535 5.7.8 credenciales no válidas\r\n" : happyServer(line)));
  await assert.rejects(
    sendOverStream(stream, { user: "tienda@gmail.com", pass: "clave app" }, "tienda@gmail.com", ["a@b.pe"], "x"),
    (error) => error instanceof SmtpError && error.code === 535 && /contraseña/.test(error.message),
  );
});

/* ----------------------------------- API ----------------------------------- */

const TIENDA = {
  whatsapp: "51916669004",
  legal: { businessName: "Joel Pasapera", ruc: "10123456789", address: "Lima", email: "dueno@example.com" },
};
const ASSETS = { fetch: async () => new Response(JSON.stringify(TIENDA)) };

/** GitHub simulado: la clave "ghp_bueno…" puede escribir; cualquier otra no. */
/** @type {typeof fetch} */
const github = async (_url, init) => {
  const auth = new Headers(init?.headers).get("Authorization") ?? "";
  const push = auth.includes("ghp_buenobuenobuenobueno");
  return new Response(JSON.stringify({ permissions: { push } }), { status: 200 });
};

/**
 * @param {string} method
 * @param {unknown} [body]
 * @param {Record<string, string>} [headers]
 * @param {string} [path]
 */
function request(method, body, headers = {}, path = "/api/reclamos") {
  return new Request(`https://nua.pages.dev${path}`, {
    method,
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.7", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

test("API: sin base de datos, el registro avisa que no está activado", async () => {
  const response = await createComplaint(request("POST", VALID), { ASSETS });
  assert.equal(response.status, 503);
});

test("API: registrar, listar con permiso, responder y frenar el spam", async () => {
  const env = { ASSETS, TIENDA_DB: fakeD1() };

  const invalid = await createComplaint(request("POST", { ...VALID, email: "" }), env);
  assert.equal(invalid.status, 422);
  assert.ok((await invalid.json()).fields.email);

  const robot = await createComplaint(request("POST", { ...VALID, website: "http://spam" }), env);
  assert.equal(robot.status, 400);

  const created = await createComplaint(request("POST", VALID), env);
  assert.equal(created.status, 201);
  const data = await created.json();
  assert.match(data.complaint.number, /^000001-\d{4}$/);
  assert.equal(data.emailed, false, "sin SMTP configurado no se envía");
  assert.equal(data.provider.ruc, "10123456789");
  assert.match(complaintText(data.complaint, data.provider), /RUC: 10123456789/);

  // Listar: sin clave, con clave sin permiso y con clave válida.
  assert.equal((await listForAdmin(request("GET"), env, github)).status, 401);
  assert.equal((await listForAdmin(request("GET", undefined, { Authorization: "Bearer ghp_maloMaloMaloMaloMalo00" }), env, github)).status, 403);
  const list = await listForAdmin(request("GET", undefined, { Authorization: "Bearer ghp_buenobuenobuenobueno" }), env, github);
  const listed = await list.json();
  assert.equal(listed.complaints.length, 1);
  assert.equal(listed.mail, false);
  assert.match(listed.complaints[0].dueDate, /^\d{4}-\d{2}-\d{2}$/);

  // Responder.
  const auth = { Authorization: "Bearer ghp_buenobuenobuenobueno" };
  const short = await respondComplaint(request("PATCH", { response: "ok" }, auth, "/api/reclamos/1"), env, "1", github);
  assert.equal(short.status, 422);
  const answered = await respondComplaint(request("PATCH", { response: "Te enviamos un frasco nuevo el lunes." }, auth, "/api/reclamos/1"), env, "1", github);
  const answer = await answered.json();
  assert.equal(answer.complaint.response, "Te enviamos un frasco nuevo el lunes.");
  assert.ok(answer.complaint.respondedAt);
  assert.equal((await respondComplaint(request("PATCH", { response: "Hola hola" }, auth, "/api/reclamos/99"), env, "99", github)).status, 404);

  // Límite: 5 hojas por hora por persona.
  for (let index = 0; index < 4; index += 1) {
    assert.equal((await createComplaint(request("POST", VALID), env)).status, 201);
  }
  assert.equal((await createComplaint(request("POST", VALID), env)).status, 429);
  // Otra persona sí puede.
  assert.equal((await createComplaint(request("POST", VALID, { "CF-Connecting-IP": "198.51.100.2" }), env)).status, 201);
});

test("bearerToken solo acepta una clave con forma de clave", () => {
  assert.equal(bearerToken(new Request("https://x", { headers: { Authorization: "Bearer ghp_abcdefghijklmnopqrstu" } })), "ghp_abcdefghijklmnopqrstu");
  assert.equal(bearerToken(new Request("https://x", { headers: { Authorization: "Basic abc" } })), null);
  assert.equal(bearerToken(new Request("https://x")), null);
});

test("la huella de quien envió la hoja se borra a los pocos días; la hoja se conserva entera", async () => {
  const db = fakeD1();
  const day = (/** @type {number} */ offset) => new Date(Date.UTC(2026, 10, 2 + offset, 15));
  const input = validateComplaint(VALID).value;
  assert.ok(input !== null);
  /** @param {number} id */
  const trace = async (id) => (await db.prepare("SELECT client_key FROM hojas WHERE id = ?").bind(id).first())?.client_key;

  const first = await insertComplaint(db, input, "huella-1", day(0));
  assert.match(first.number, /^000001-2026$/);
  assert.equal(await trace(first.id), "huella-1");
  assert.equal(await countRecent(db, "huella-1", day(-1)), 1, "ese día aún sirve para frenar envíos en masa");

  const later = await insertComplaint(db, input, "huella-2", day(TRACE_KEEP_DAYS + 2));
  assert.equal(await trace(first.id), "", "la huella antigua ya no está");
  assert.equal(await trace(later.id), "huella-2");

  // Los datos de la hoja no se tocan: el reglamento del Libro obliga a conservarlos.
  const [newest, oldest] = await listComplaints(db, 10);
  assert.equal(oldest.consumerName, input.consumerName);
  assert.equal(oldest.docNumber, input.docNumber);
  assert.equal(newest.number, "000002-2026");
});
