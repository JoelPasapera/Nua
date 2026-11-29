// @ts-check

/**
 * @file Lógica de las rutas /api/reclamos.
 * Responsabilidad única: registrar hojas (público), listarlas y responderlas
 * (panel), y enviar los correos que corresponden. Las funciones de
 * functions/api/reclamos solo traducen la petición y llaman aquí.
 */

import { validateComplaint, responseDueDate } from "../../js/domain/complaint.js";
import { json, fail } from "../http.js";
import { loadStoreSettings } from "../site-assets.js";
import { countRecent, getComplaint, insertComplaint, listComplaints, saveResponse } from "./complaint-db.js";
import { bearerToken, canAdminister } from "./admin-auth.js";
import { providerFrom } from "./provider.js";
import { consumerCopy, ownerNotice, responseMail } from "./complaint-mail.js";
import { mailConfigured, sendMail, senderAddress } from "../mail/smtp-socket.js";

/** @typedef {import("./complaint-db.js").D1Database} D1Database */
/** @typedef {import("../../js/domain/complaint.js").Complaint} Complaint */

/**
 * @typedef {import("../site-assets.js").AssetsEnv & import("../mail/smtp-socket.js").MailEnv & { RECLAMOS_DB?: D1Database, GITHUB_API_URL?: string }} ComplaintEnv
 */

/** Máximo de hojas por persona (IP) cada hora. */
const MAX_PER_HOUR = 5;

/** Tamaño máximo del cuerpo de la petición. */
const MAX_BODY_BYTES = 32 * 1024;

/** Tiempo máximo de espera para cada correo. */
const MAIL_TIMEOUT_MS = 10_000;

/**
 * Huella anónima del cliente (IP + día): sirve para limitar envíos sin guardar la IP.
 * @param {Request} request
 * @param {Date} now
 * @returns {Promise<string>}
 */
async function clientKey(request, now) {
  const ip = request.headers.get("CF-Connecting-IP") ?? "local";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${ip}|${now.toISOString().slice(0, 10)}|nua-reclamos`));
  return [...new Uint8Array(digest)].slice(0, 16).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Lee un cuerpo JSON pequeño.
 * @param {Request} request
 * @returns {Promise<unknown>}  undefined si no es JSON válido o es muy grande.
 */
async function readJson(request) {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return undefined;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/**
 * Envía un correo sin dejar que un fallo o una demora tumben la respuesta.
 * @param {ComplaintEnv} env
 * @param {Parameters<typeof sendMail>[1]} message
 * @returns {Promise<boolean>}  true si se entregó al servidor de correo.
 */
async function trySend(env, message) {
  if (!mailConfigured(env) || message.to.some((address) => address === "")) {
    return false;
  }
  /** @type {Promise<boolean>} */
  const timeout = new Promise((resolve) => {
    setTimeout(() => resolve(false), MAIL_TIMEOUT_MS);
  });
  const send = sendMail(env, message).then(() => true, (error) => {
    console.error("Correo no enviado:", error instanceof Error ? error.message : error);
    return false;
  });
  return Promise.race([send, timeout]);
}

/**
 * Hoja con su fecha límite, para el panel.
 * @param {Complaint} complaint
 * @returns {Complaint & { dueDate: string }}
 */
function withDueDate(complaint) {
  return { ...complaint, dueDate: responseDueDate(complaint.createdAt) };
}

/**
 * POST /api/reclamos: registra una hoja.
 * @param {Request} request
 * @param {ComplaintEnv} env
 * @returns {Promise<Response>}
 */
export async function createComplaint(request, env) {
  const db = env.RECLAMOS_DB;
  if (db === undefined) {
    return fail("El Libro de Reclamaciones aún no está activado en el servidor. Escríbenos por WhatsApp mientras tanto.", 503);
  }
  const body = await readJson(request);
  if (body === undefined) {
    return fail("No se pudo leer el formulario.", 400);
  }
  // Campo trampa invisible: solo lo llenan los robots.
  const record = typeof body === "object" && body !== null ? /** @type {Record<string, unknown>} */ (body) : {};
  if (typeof record.website === "string" && record.website !== "") {
    return fail("No se pudo registrar la hoja.", 400);
  }
  const result = validateComplaint(body);
  if (!result.ok) {
    return json({ error: "Revisa los campos marcados.", fields: result.errors }, 422);
  }

  const now = new Date();
  const key = await clientKey(request, now);
  if (await countRecent(db, key, new Date(now.getTime() - 60 * 60 * 1000)) >= MAX_PER_HOUR) {
    return fail("Registraste varias hojas en poco tiempo. Inténtalo de nuevo en una hora.", 429);
  }

  const complaint = await insertComplaint(db, result.value, key, now);
  const origin = new URL(request.url).origin;
  const provider = providerFrom(await loadStoreSettings(env, origin), origin);
  const ownerEmail = provider.email || senderAddress(env);

  const [emailed] = await Promise.all([
    trySend(env, consumerCopy(complaint, provider, ownerEmail)),
    trySend(env, ownerNotice(complaint, provider, ownerEmail)),
  ]);

  return json({ complaint: withDueDate(complaint), provider, emailed }, 201);
}

/**
 * Comprueba la clave del panel. null si es válida; si no, la respuesta de error.
 * @param {Request} request
 * @param {ComplaintEnv} env
 * @param {typeof fetch} [fetcher]
 * @returns {Promise<Response | null>}
 */
async function requireAdmin(request, env, fetcher) {
  const token = bearerToken(request);
  if (token === null) {
    return fail("Conecta GitHub en el panel para ver los reclamos.", 401);
  }
  if (!(await canAdminister(token, fetcher, env.GITHUB_API_URL))) {
    return fail("Esa clave de GitHub no tiene permiso de escritura en el repositorio de la tienda.", 403);
  }
  return null;
}

/**
 * GET /api/reclamos: lista para el panel.
 * @param {Request} request
 * @param {ComplaintEnv} env
 * @param {typeof fetch} [fetcher]
 * @returns {Promise<Response>}
 */
export async function listForAdmin(request, env, fetcher) {
  const denied = await requireAdmin(request, env, fetcher);
  if (denied !== null) {
    return denied;
  }
  if (env.RECLAMOS_DB === undefined) {
    return json({ complaints: [], configured: false, mail: mailConfigured(env) });
  }
  const complaints = await listComplaints(env.RECLAMOS_DB, 500);
  return json({ complaints: complaints.map(withDueDate), configured: true, mail: mailConfigured(env) });
}

/**
 * PATCH /api/reclamos/<id>: guarda la respuesta y la envía al consumidor.
 * @param {Request} request
 * @param {ComplaintEnv} env
 * @param {string} rawId
 * @param {typeof fetch} [fetcher]
 * @returns {Promise<Response>}
 */
export async function respondComplaint(request, env, rawId, fetcher) {
  const denied = await requireAdmin(request, env, fetcher);
  if (denied !== null) {
    return denied;
  }
  const db = env.RECLAMOS_DB;
  const id = Number(rawId);
  if (db === undefined || !Number.isInteger(id) || id <= 0) {
    return fail("Hoja no encontrada.", 404);
  }
  const body = await readJson(request);
  const record = typeof body === "object" && body !== null ? /** @type {Record<string, unknown>} */ (body) : {};
  const response = typeof record.response === "string" ? record.response.trim().replace(/\r\n?/g, "\n") : "";
  if (response.length < 5 || response.length > 5000) {
    return fail("Escribe la respuesta (entre 5 y 5000 caracteres).", 422);
  }
  if ((await getComplaint(db, id)) === null) {
    return fail("Hoja no encontrada.", 404);
  }

  const complaint = /** @type {Complaint} */ (await saveResponse(db, id, response, new Date()));
  const origin = new URL(request.url).origin;
  const provider = providerFrom(await loadStoreSettings(env, origin), origin);
  const ownerEmail = provider.email || senderAddress(env);
  const emailed = complaint.responseChannel === "correo" && await trySend(env, responseMail(complaint, provider, ownerEmail));

  return json({ complaint: withDueDate(complaint), emailed });
}
