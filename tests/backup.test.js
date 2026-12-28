// @ts-check

/**
 * @file Pruebas de la copia de pedidos y reclamos: lo que escribe cada hoja,
 * el libro de Excel de varias hojas (contrastado con openpyxl) y la lectura
 * por páginas con la que el panel trae todos los pedidos y todas las hojas,
 * por muchos que sean.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { fakeD1 } from "./helpers/fake-d1.js";
import { skipWithout } from "./helpers/tools.js";
import { complaintRows, complaintsBackupName, complaintsWorkbook } from "../js/admin/backup/complaint-sheets.js";
import { orderItemRows, orderRows, ordersBackupName, ordersWorkbook } from "../js/admin/backup/order-sheets.js";
import { readXlsx } from "../js/admin/import/xlsx-reader.js";
import { tabNames, writeWorkbook } from "../js/admin/import/xlsx-writer.js";
import { fetchAllComplaints } from "../js/data/complaints-api.js";
import { fetchAllOrders } from "../js/data/orders-api.js";
import { validateComplaint } from "../js/domain/complaint.js";
import { limaDate, limaTime } from "../js/domain/lima-date.js";
import { listForAdmin } from "../server/complaints/complaint-api.js";
import { insertComplaint } from "../server/complaints/complaint-db.js";
import { listOrdersForAdmin } from "../server/orders/order-api.js";
import { insertOrder, listOrders } from "../server/orders/order-db.js";

/** GitHub simulado: solo "ghp_buenobuenobuenobueno" puede escribir. */
/** @type {typeof fetch} */
const github = async (_url, init) => {
  const push = (new Headers(init?.headers).get("Authorization") ?? "").includes("ghp_buenobuenobuenobueno");
  return new Response(JSON.stringify({ permissions: { push } }));
};
const TOKEN = "ghp_buenobuenobuenobueno";
const ADMIN = { Authorization: `Bearer ${TOKEN}` };

/**
 * @param {string} path
 * @param {Record<string, string>} [headers]
 * @returns {Request}
 */
function get(path, headers = ADMIN) {
  return new Request(`https://nua.pages.dev${path}`, { headers });
}

/** Dos pedidos de muestra, del más reciente al más antiguo, como los entrega el servidor. */
/** @type {import("../js/data/orders-api.js").OrderView[]} */
const ORDERS = [
  {
    reference: "NUA-BBB222",
    // 03:06 UTC del día 11 son las 22:06 del día 10 en Lima.
    createdAt: "2026-12-11T03:06:31.120Z",
    updatedAt: "2026-12-11T03:09:02.000Z",
    channel: "mercadopago",
    status: "pagado",
    items: [
      { id: "p005:coco", title: "Gel de ducha 500 ml (Aroma: Coco)", quantity: 6, unitCents: 2000 },
      { id: "p002:unica", title: "Jabón exfoliante de café 120 g", quantity: 1, unitCents: 1590 },
    ],
    totalCents: 13590,
    payerName: "",
    payment: { id: "1234567890", status: "approved", amountCents: 13590, method: "visa", approvedAt: "2026-12-11T03:08:55.000Z" },
    problem: null,
  },
  {
    reference: "NUA-AAA111",
    createdAt: "2026-12-09T15:30:00.000Z",
    updatedAt: "2026-12-09T15:30:00.000Z",
    channel: "yape",
    status: "nuevo",
    items: [{ id: "p039:unica", title: "Prestobarba", quantity: 12, unitCents: 500 }],
    totalCents: 6000,
    payerName: "María Quispe",
    payment: null,
    problem: "«Prestobarba»: el cliente pidió 12 y quedaban 10.",
  },
];

/**
 * Una hoja de reclamación de muestra, ya validada.
 * @param {Record<string, unknown>} [changes]
 * @returns {import("../js/domain/complaint.js").ComplaintInput}
 */
function complaintInput(changes = {}) {
  const result = validateComplaint({
    consumerName: "Ana Quispe Rojas",
    docType: "dni",
    docNumber: "45678912",
    address: "Av. Riva Agüero 123, El Agustino",
    phone: "987654321",
    email: "ana@example.com",
    isMinor: false,
    itemType: "producto",
    amount: "39,90",
    itemDescription: "Shampoo sin sulfatos 400 ml",
    orderRef: "NUA-AAA111",
    kind: "reclamo",
    detail: "El frasco llegó abierto y con la mitad del contenido.",
    request: "Cambio del producto.",
    responseChannel: "correo",
    accepted: true,
    ...changes,
  });
  assert.ok(result.ok);
  return result.value;
}

/* ------------------------------ Fecha y hora ------------------------------ */

test("la hora de Lima acompaña a su fecha, también cuando en UTC ya es el día siguiente", () => {
  const instant = new Date("2026-12-11T03:06:31.120Z");
  assert.equal(limaDate(instant), "2026-12-10");
  assert.equal(limaTime(instant), "22:06");
  assert.equal(limaTime(new Date("2026-12-10T05:00:00.000Z")), "00:00");
  assert.equal(limaTime(new Date("2026-12-10T04:59:59.999Z")), "23:59");
});

/* ------------------------------ Hojas de pedidos ------------------------------ */

test("copia de pedidos: una fila por pedido, con el pago y el aviso, en hora de Lima", () => {
  const rows = orderRows(ORDERS);
  assert.deepEqual(rows[0], [
    "Código", "Fecha", "Hora", "Canal", "Estado", "Productos", "Unidades", "Total (S/)",
    "Yape a nombre de", "Pago en línea", "Monto pagado (S/)", "N.° de operación", "Medio de pago", "Pago aprobado",
    "Aviso", "Último cambio",
  ]);
  assert.deepEqual(rows[1], [
    "NUA-BBB222", "2026-12-10", "22:06", "Mercado Pago", "Pagado: por entregar", 2, 7, 135.9,
    "", "aprobado", 135.9, "1234567890", "visa", "2026-12-10 22:08",
    null, "2026-12-10 22:09",
  ]);
  assert.deepEqual(rows[2], [
    "NUA-AAA111", "2026-12-09", "10:30", "Yape + WhatsApp", "Nuevo: confirmar pago", 1, 12, 60,
    "María Quispe", null, null, null, null, null,
    "«Prestobarba»: el cliente pidió 12 y quedaban 10.", "2026-12-09 10:30",
  ]);
  // Sin pedidos queda solo el encabezado.
  assert.equal(orderRows([]).length, 1);
});

test("copia de pedidos: una fila por producto pedido, para sumar ventas por producto", () => {
  const rows = orderItemRows(ORDERS);
  assert.deepEqual(rows[0], ["Código de pedido", "Fecha", "Estado", "Producto", "Cantidad", "Precio unitario (S/)", "Importe (S/)", "Código de producto"]);
  assert.deepEqual(rows.slice(1), [
    ["NUA-BBB222", "2026-12-10", "Pagado: por entregar", "Gel de ducha 500 ml (Aroma: Coco)", 6, 20, 120, "p005:coco"],
    ["NUA-BBB222", "2026-12-10", "Pagado: por entregar", "Jabón exfoliante de café 120 g", 1, 15.9, 15.9, "p002:unica"],
    ["NUA-AAA111", "2026-12-09", "Nuevo: confirmar pago", "Prestobarba", 12, 5, 60, "p039:unica"],
  ]);
  // Los importes de un pedido suman su total.
  const total = rows.slice(1, 3).reduce((sum, row) => sum + Number(row[6]), 0);
  assert.equal(Math.round(total * 100), ORDERS[0].totalCents);
});

test("copia de pedidos: el libro dice de cuándo es, qué abarca y cómo cuidarlo", () => {
  const now = new Date("2026-12-11T04:15:00.000Z");
  const sheets = ordersWorkbook(ORDERS, now, "Núa");
  assert.deepEqual(sheets.map((sheet) => sheet.name), ["Pedidos", "Productos pedidos", "Sobre esta copia"]);
  assert.deepEqual([...(sheets[0].moneyColumns ?? [])], [7, 10]);
  assert.deepEqual([...(sheets[1].moneyColumns ?? [])], [5, 6]);

  const about = new Map(sheets[2].rows.slice(1).map((row) => [row[0], row[1]]));
  assert.equal(about.get("Tienda"), "Núa");
  assert.equal(about.get("Copia hecha el"), "2026-12-10 23:15 (hora de Lima)");
  assert.equal(about.get("Pedidos en la copia"), 2);
  assert.equal(about.get("Del"), "2026-12-09");
  assert.equal(about.get("Al"), "2026-12-10");
  assert.match(String(about.get("Datos personales")), /nombre con el que cada cliente dijo yapear/);

  // El nombre del archivo lleva la fecha de Lima, no la de UTC.
  assert.equal(ordersBackupName(now), "pedidos-nua-2026-12-10.xlsx");
  // Sin pedidos no hay fechas que anunciar.
  const empty = new Map(ordersWorkbook([], now, "Núa")[2].rows.map((row) => [row[0], row[1]]));
  assert.equal(empty.get("Pedidos en la copia"), 0);
  assert.equal(empty.has("Del"), false);
});

/* ------------------------------ Hoja de reclamos ------------------------------ */

test("copia del Libro de Reclamaciones: una fila por hoja, con todos sus datos y su respuesta", () => {
  /** @type {import("../js/data/complaints-api.js").ComplaintWithDue[]} */
  const complaints = [
    {
      ...complaintInput({ kind: "queja", isMinor: true, guardianName: "Rosa Rojas", amount: "", itemType: "servicio", responseChannel: "domicilio", orderRef: "" }),
      id: 2, number: "000002-2026", createdAt: "2026-12-11T03:06:31.120Z", response: null, respondedAt: null, dueDate: "2027-01-04",
    },
    {
      ...complaintInput(),
      id: 1, number: "000001-2026", createdAt: "2026-12-01T14:00:00.000Z", response: "Le cambiamos el producto el 2 de diciembre.", respondedAt: "2026-12-02T16:45:00.000Z", dueDate: "2026-12-23",
    },
  ];
  const rows = complaintRows(complaints);
  assert.equal(rows[0].length, 23);
  assert.deepEqual(rows[1], [
    "000002-2026", "2026-12-10", "22:06", "Queja", "Ana Quispe Rojas", "DNI", "45678912", "Av. Riva Agüero 123, El Agustino", "987654321", "ana@example.com",
    "Sí", "Rosa Rojas", "Servicio", null, "Shampoo sin sulfatos 400 ml", "",
    "El frasco llegó abierto y con la mitad del contenido.", "Cambio del producto.", "Domicilio", "2027-01-04", "Pendiente", null, null,
  ]);
  assert.deepEqual(rows[2].slice(10, 16), ["No", null, "Producto", 39.9, "Shampoo sin sulfatos 400 ml", "NUA-AAA111"]);
  assert.deepEqual(rows[2].slice(18), ["Correo", "2026-12-23", "Respondida", "2026-12-02 11:45", "Le cambiamos el producto el 2 de diciembre."]);

  const now = new Date("2026-12-11T04:15:00.000Z");
  const sheets = complaintsWorkbook(complaints, now, "Núa");
  assert.deepEqual(sheets.map((sheet) => sheet.name), ["Reclamos", "Sobre esta copia"]);
  const about = new Map(sheets[1].rows.slice(1).map((row) => [row[0], row[1]]));
  assert.equal(about.get("Hojas en la copia"), 2);
  assert.equal(about.get("Por responder"), 1);
  assert.equal(about.get("Del"), "2026-12-01");
  assert.match(String(about.get("Datos personales")), /no la compartas/);
  assert.equal(complaintsBackupName(now), "reclamos-nua-2026-12-10.xlsx");
});

/* ------------------------------ Libro de Excel ------------------------------ */

test("los nombres de pestaña quedan válidos para Excel y sin repetir", () => {
  assert.deepEqual(tabNames(["Pedidos", "Productos pedidos"]), ["Pedidos", "Productos pedidos"]);
  // Caracteres prohibidos fuera, y nunca más de 31.
  assert.deepEqual(tabNames(["Ventas 12/2026: [todo]*?"]), ["Ventas 12 2026   todo"]);
  assert.equal(tabNames(["x".repeat(40)])[0].length, 31);
  // Vacío o repetido (aunque cambien las mayúsculas): se distingue con un número.
  assert.deepEqual(tabNames(["", "Pedidos", "pedidos", "PEDIDOS"]), ["Hoja", "Pedidos", "pedidos (2)", "PEDIDOS (3)"]);
  const long = tabNames(["a".repeat(31), "a".repeat(31)]);
  assert.equal(long[1].length, 31);
  assert.ok(long[1].endsWith(" (2)"));
});

test("un libro necesita al menos una hoja", async () => {
  await assert.rejects(() => writeWorkbook([]), /al menos una hoja/);
});

test("el libro de varias hojas lo abre openpyxl: pestañas, valores, dinero con dos decimales y encabezado fijo", { skip: skipWithout("python", "openpyxl") }, async () => {
  const blob = await writeWorkbook(ordersWorkbook(ORDERS, new Date("2026-12-11T04:15:00.000Z"), "Núa & «Cía» <prueba>"));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const file = join(mkdtempSync(join(tmpdir(), "copia-")), "pedidos.xlsx");
  writeFileSync(file, bytes);

  const script = [
    "import sys, json, openpyxl",
    "book = openpyxl.load_workbook(sys.argv[1])",
    "out = {'names': book.sheetnames, 'sheets': {}, 'formats': {}, 'frozen': {}}",
    "for sheet in book.worksheets:",
    "    out['sheets'][sheet.title] = [[cell for cell in row] for row in sheet.iter_rows(values_only=True)]",
    "    out['frozen'][sheet.title] = sheet.freeze_panes",
    "out['formats'] = {'total': book['Pedidos']['H2'].number_format, 'unidades': book['Pedidos']['G2'].number_format, 'negrita': book['Pedidos']['A1'].font.b, 'normal': book['Pedidos']['A2'].font.b}",
    "print(json.dumps(out, default=str))",
  ].join("\n");
  const book = JSON.parse(execFileSync("python3", ["-c", script, file]).toString());

  assert.deepEqual(book.names, ["Pedidos", "Productos pedidos", "Sobre esta copia"]);
  assert.deepEqual(book.sheets.Pedidos[1].slice(0, 8), ["NUA-BBB222", "2026-12-10", "22:06", "Mercado Pago", "Pagado: por entregar", 2, 7, 135.9]);
  assert.equal(book.sheets.Pedidos[2][8], "María Quispe");
  assert.deepEqual(book.sheets["Productos pedidos"][3], ["NUA-AAA111", "2026-12-09", "Nuevo: confirmar pago", "Prestobarba", 12, 5, 60, "p039:unica"]);
  assert.equal(book.sheets["Sobre esta copia"][1][1], "Núa & «Cía» <prueba>");
  assert.deepEqual(book.formats, { total: "0.00", unidades: "General", negrita: true, normal: false });
  assert.deepEqual(book.frozen, { "Pedidos": "A2", "Productos pedidos": "A2", "Sobre esta copia": "A2" });

  // El lector propio (el de la importación) abre el mismo archivo por su primera hoja.
  const own = await readXlsx(bytes);
  assert.equal(own[1][0], "NUA-BBB222");
  assert.equal(own[2][8], "María Quispe");
});

/**
 * Lo que un cliente puede dejar escrito en un pedido o en una hoja de reclamación y acabar en la copia:
 * texto que parece una fórmula y caracteres que un XML no admite.
 */
const AWKWARD_ROWS = Object.freeze([
  ["Caso", "Valor"],
  ["fórmula", "=1+1"],
  ["enlace", '=HYPERLINK("http://example.com","pulsa")'],
  ["más", "+51999888777"],
  ["menos", "-1+2"],
  ["arroba", "@SUM(1,2)"],
  ["control", "a\u0001b\u0008c\u000Bd"],
  ["no caracteres", "x\uFFFFy\uFFFEz"],
  ["marcas", 'a ]]> b <c> & "d"'],
  ["salto", "línea 1\nlínea 2"],
  ["infinito", Number.POSITIVE_INFINITY],
  ["no es número", Number.NaN],
  ["número", 12.5],
]);

test("lo que escribe un cliente no estropea la copia: va como texto, sin caracteres que el libro no admita", async () => {
  const blob = await writeWorkbook([{ name: "Casos", rows: AWKWARD_ROWS }]);
  const rows = await readXlsx(new Uint8Array(await blob.arrayBuffer()));
  const values = new Map(rows.map((row) => [row[0], row[1]]));

  // Lo que parece una fórmula se guarda tal cual, como texto.
  for (const [name, text] of AWKWARD_ROWS.slice(1, 6)) {
    assert.equal(values.get(String(name)), text);
  }
  // Los caracteres que dejarían el libro ilegible se quitan; el resto del texto queda.
  assert.equal(values.get("control"), "abcd");
  assert.equal(values.get("no caracteres"), "xyz");
  assert.equal(values.get("marcas"), 'a ]]> b <c> & "d"');
  assert.equal(values.get("salto"), "línea 1\nlínea 2");
  // Una cifra imposible deja la celda vacía; una normal se escribe.
  assert.equal(values.get("infinito"), undefined);
  assert.equal(values.get("no es número"), undefined);
  assert.equal(values.get("número"), "12.5");
});

test("openpyxl abre ese libro y ve texto donde un cliente escribió algo con forma de fórmula", { skip: skipWithout("python", "openpyxl") }, async () => {
  const blob = await writeWorkbook([{ name: "Casos", rows: AWKWARD_ROWS }]);
  const file = join(mkdtempSync(join(tmpdir(), "copia-")), "casos.xlsx");
  writeFileSync(file, new Uint8Array(await blob.arrayBuffer()));

  const script = [
    "import sys, json, openpyxl",
    "sheet = openpyxl.load_workbook(sys.argv[1]).active",
    "print(json.dumps({row[0].value: [row[1].data_type, row[1].value] for row in sheet.iter_rows(min_row=2)}))",
  ].join("\n");
  const cells = JSON.parse(execFileSync("python3", ["-c", script, file]).toString());

  // "s" es texto; una fórmula sería "f".
  assert.deepEqual(cells["fórmula"], ["s", "=1+1"]);
  assert.deepEqual(cells.enlace, ["s", '=HYPERLINK("http://example.com","pulsa")']);
  assert.deepEqual(cells["más"], ["s", "+51999888777"]);
  assert.deepEqual(cells.menos, ["s", "-1+2"]);
  assert.deepEqual(cells.arroba, ["s", "@SUM(1,2)"]);
  assert.deepEqual(cells["no caracteres"], ["s", "xyz"]);
  assert.deepEqual(cells.infinito, ["n", null]);
  assert.deepEqual(cells["número"], ["n", 12.5]);
});

/* ------------------------------ Lectura por páginas ------------------------------ */

/**
 * Registra pedidos con instantes elegidos (varios comparten el mismo milisegundo).
 * @param {import("../server/db.js").D1Database} db
 * @returns {Promise<string[]>}  Los códigos en el orden en que deben salir: del más reciente al más antiguo.
 */
async function seedOrders(db) {
  /** @type {Array<[string, string]>} */
  const stamps = [
    ["NUA-AAA222", "2026-12-01T10:00:00.000Z"],
    ["NUA-BBB222", "2026-12-02T10:00:00.000Z"],
    ["NUA-CCC222", "2026-12-03T10:00:00.000Z"],
    // Tres en el mismo instante: el orden entre ellos lo decide el código.
    ["NUA-DDD222", "2026-12-03T10:00:00.000Z"],
    ["NUA-EEE222", "2026-12-03T10:00:00.000Z"],
    ["NUA-FFF222", "2026-12-04T10:00:00.000Z"],
    ["NUA-GGG222", "2026-12-05T10:00:00.000Z"],
  ];
  for (const [reference, stamp] of stamps) {
    await insertOrder(db, {
      reference,
      channel: "whatsapp",
      status: "nuevo",
      items: [{ id: "p3:unica", title: "Peine", quantity: 1, unitCents: 590 }],
      totalCents: 590,
      payerName: "",
    }, "huella", new Date(stamp));
  }
  return ["NUA-GGG222", "NUA-FFF222", "NUA-EEE222", "NUA-DDD222", "NUA-CCC222", "NUA-BBB222", "NUA-AAA222"];
}

test("los pedidos se leen por páginas sin saltarse ni repetir ninguno, ni siquiera los del mismo instante", async () => {
  const db = fakeD1();
  const expected = await seedOrders(db);
  const env = { ASSETS: { fetch: async () => new Response("{}") }, TIENDA_DB: db };

  // Con el almacén: cada página empieza donde terminó la anterior.
  const first = await listOrders(db, 3);
  assert.deepEqual(first.map((order) => order.reference), expected.slice(0, 3));
  const last = first[first.length - 1];
  const second = await listOrders(db, 3, { createdAt: last.createdAt, reference: last.reference });
  assert.deepEqual(second.map((order) => order.reference), expected.slice(3, 6));

  // Con la API: «next» lleva a la página siguiente y falta cuando ya no hay más.
  /** @type {string[]} */
  const seen = [];
  /** @type {string | null} */
  let next = null;
  let pages = 0;
  do {
    /** @type {string} */
    const path = next === null ? "/api/pedidos" : `/api/pedidos?antes=${encodeURIComponent(next)}`;
    /** @type {{ orders: Array<{ reference: string }>, next: string | null }} */
    const page = await (await listOrdersForAdmin(get(path), env, github, 3)).json();
    seen.push(...page.orders.map((order) => order.reference));
    next = page.next;
    pages += 1;
  } while (next !== null && pages < 10);
  assert.deepEqual(seen, expected);
  assert.equal(pages, 3);

  // Una página exactamente llena al final anuncia otra, que llega vacía y sin «next».
  const exact = await (await listOrdersForAdmin(get("/api/pedidos"), env, github, 7)).json();
  assert.equal(exact.orders.length, 7);
  const after = await (await listOrdersForAdmin(get(`/api/pedidos?antes=${encodeURIComponent(exact.next)}`), env, github, 7)).json();
  assert.deepEqual([after.orders.length, after.next], [0, null]);

  // Sin página que seguir, la lista de siempre no trae «next».
  const all = await (await listOrdersForAdmin(get("/api/pedidos"), env, github)).json();
  assert.deepEqual([all.orders.length, all.next], [7, null]);

  // Una marca mal escrita se rechaza; sin la clave del panel, nada.
  for (const bad of ["ayer", "2026-12-03T10:00:00.000Z", "2026-12-03T10:00:00.000Z~hola", "2026-12-03~NUA-CCC222", "' OR 1=1 --~NUA-CCC222"]) {
    assert.equal((await listOrdersForAdmin(get(`/api/pedidos?antes=${encodeURIComponent(bad)}`), env, github)).status, 400, bad);
  }
  assert.equal((await listOrdersForAdmin(get("/api/pedidos?antes=x", {}), env, github)).status, 401);
  // Sin base de datos: lista vacía, sin más páginas.
  const none = await (await listOrdersForAdmin(get("/api/pedidos"), { ASSETS: env.ASSETS }, github)).json();
  assert.deepEqual([none.orders, none.next, none.configured], [[], null, false]);
});

test("las hojas de reclamación se leen por páginas, de la más reciente a la más antigua", async () => {
  const db = fakeD1();
  for (let index = 1; index <= 5; index += 1) {
    await insertComplaint(db, complaintInput({ consumerName: `Cliente ${index}` }), "huella", new Date(`2026-12-0${index}T10:00:00.000Z`));
  }
  const env = { ASSETS: { fetch: async () => new Response("{}") }, TIENDA_DB: db };

  /** @type {string[]} */
  const seen = [];
  /** @type {number | null} */
  let next = null;
  let pages = 0;
  do {
    /** @type {string} */
    const path = next === null ? "/api/reclamos" : `/api/reclamos?antes=${next}`;
    /** @type {{ complaints: Array<{ consumerName: string }>, next: number | null }} */
    const page = await (await listForAdmin(get(path), env, github, 2)).json();
    seen.push(...page.complaints.map((complaint) => complaint.consumerName));
    next = page.next;
    pages += 1;
  } while (next !== null && pages < 10);
  assert.deepEqual(seen, ["Cliente 5", "Cliente 4", "Cliente 3", "Cliente 2", "Cliente 1"]);
  assert.equal(pages, 3);

  const all = await (await listForAdmin(get("/api/reclamos"), env, github)).json();
  assert.deepEqual([all.complaints.length, all.next], [5, null]);
  for (const bad of ["0", "-3", "1.5", "abc", "1 OR 1=1"]) {
    assert.equal((await listForAdmin(get(`/api/reclamos?antes=${encodeURIComponent(bad)}`), env, github)).status, 400, bad);
  }
  assert.equal((await listForAdmin(get("/api/reclamos", {}), env, github)).status, 401);
});

test("el panel trae todos los pedidos y todas las hojas página a página, y se detiene si el servidor falla", async () => {
  const db = fakeD1();
  const expected = await seedOrders(db);
  for (let index = 1; index <= 5; index += 1) {
    await insertComplaint(db, complaintInput({ consumerName: `Cliente ${index}` }), "huella", new Date(`2026-12-0${index}T10:00:00.000Z`));
  }
  const env = { ASSETS: { fetch: async () => new Response("{}") }, TIENDA_DB: db };

  // El «servidor»: las mismas funciones que atienden /api/pedidos y /api/reclamos, con páginas pequeñas.
  const original = globalThis.fetch;
  /** @type {string[]} */
  const calls = [];
  let failAfter = Infinity;
  globalThis.fetch = /** @type {typeof fetch} */ (async (input, init) => {
    const url = new URL(String(input), "https://nua.pages.dev");
    calls.push(`${url.pathname}${url.search}`);
    if (calls.length > failAfter) {
      return new Response(JSON.stringify({ error: "La base de datos no respondió." }), { status: 503 });
    }
    const request = new Request(url, { headers: init?.headers });
    return url.pathname === "/api/pedidos" ? listOrdersForAdmin(request, env, github, 3) : listForAdmin(request, env, github, 2);
  });

  try {
    /** @type {number[]} */
    const progress = [];
    const orders = await fetchAllOrders(TOKEN, (loaded) => progress.push(loaded));
    assert.ok(orders.ok);
    assert.deepEqual(orders.ok ? orders.orders.map((order) => order.reference) : [], expected);
    assert.deepEqual(progress, [3, 6, 7]);
    assert.equal(calls.length, 3);
    assert.equal(calls[0], "/api/pedidos");
    assert.match(calls[1], /^\/api\/pedidos\?antes=2026-12-03T10%3A00%3A00\.000Z~NUA-EEE222$/);

    calls.length = 0;
    const complaints = await fetchAllComplaints(TOKEN);
    assert.ok(complaints.ok);
    assert.deepEqual(complaints.ok ? complaints.complaints.map((complaint) => complaint.consumerName) : [], ["Cliente 5", "Cliente 4", "Cliente 3", "Cliente 2", "Cliente 1"]);
    assert.deepEqual(calls, ["/api/reclamos", "/api/reclamos?antes=4", "/api/reclamos?antes=2"]);

    // Si una página falla, no se entrega una copia a medias: se dice el error.
    calls.length = 0;
    failAfter = 1;
    const broken = await fetchAllOrders(TOKEN);
    assert.deepEqual(broken, { ok: false, message: "La base de datos no respondió." });
    // Con otra clave, el servidor no entrega nada.
    failAfter = Infinity;
    const stranger = await fetchAllOrders("ghp_otraotraotraotraotra");
    assert.equal(stranger.ok, false);
  } finally {
    globalThis.fetch = original;
  }
});
