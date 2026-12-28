// @ts-check

/**
 * @file Almacén de hojas de reclamación en Cloudflare D1 (SQLite).
 * Responsabilidad única: crear la tabla si no existe, guardar hojas nuevas con
 * número correlativo, listarlas, registrar la respuesta del proveedor y
 * contar envíos recientes de un mismo cliente (para frenar el spam).
 *
 * La base se enlaza en Cloudflare Pages con el nombre TIENDA_DB
 * (Settings → Bindings → D1 database). La tabla se crea sola.
 */

import { complaintNumber } from "../../js/domain/complaint.js";

/** @typedef {import("../../js/domain/complaint.js").ComplaintInput} ComplaintInput */
/** @typedef {import("../../js/domain/complaint.js").Complaint} Complaint */

/** @typedef {import("../db.js").D1Database} D1Database */

/**
 * Fila de la tabla.
 * @typedef {Object} ComplaintRow
 * @property {number} id
 * @property {string} created_at
 * @property {string} data
 * @property {string | null} response
 * @property {string | null} responded_at
 */

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS hojas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    data TEXT NOT NULL,
    response TEXT,
    responded_at TEXT,
    client_key TEXT NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS hojas_cliente ON hojas (client_key, created_at)",
];

/**
 * Días que se conserva la huella anónima de quien envió la hoja (se calcula
 * con su IP y el día). Solo sirve para frenar envíos en masa durante esa hora.
 * Los datos de la hoja, en cambio, se conservan: lo exige el reglamento del Libro.
 */
export const TRACE_KEEP_DAYS = 2;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Bases ya preparadas en esta instancia (la tabla se crea una sola vez). */
const ready = new WeakSet();

/**
 * Crea la tabla si hace falta.
 * @param {D1Database} db
 * @returns {Promise<void>}
 */
export async function ensureSchema(db) {
  if (ready.has(db)) {
    return;
  }
  await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
  ready.add(db);
}

/**
 * Convierte una fila en una hoja.
 * @param {ComplaintRow} row
 * @returns {Complaint}
 */
export function rowToComplaint(row) {
  const input = /** @type {ComplaintInput} */ (JSON.parse(row.data));
  return {
    ...input,
    id: row.id,
    number: complaintNumber(row.id, row.created_at),
    createdAt: row.created_at,
    response: row.response,
    respondedAt: row.responded_at,
  };
}

/**
 * Guarda una hoja nueva y la devuelve con su número.
 * @param {D1Database} db
 * @param {ComplaintInput} input
 * @param {string} clientKey
 * @param {Date} now
 * @returns {Promise<Complaint>}
 */
export async function insertComplaint(db, input, clientKey, now) {
  await ensureSchema(db);
  const createdAt = now.toISOString();
  const insert = db
    .prepare("INSERT INTO hojas (created_at, data, client_key) VALUES (?, ?, ?) RETURNING id")
    .bind(createdAt, JSON.stringify(input), clientKey);
  // En el mismo viaje a la base se sueltan las huellas que ya no sirven para frenar envíos en masa.
  const traceLimit = new Date(now.getTime() - TRACE_KEEP_DAYS * DAY_MS).toISOString();
  const forgetTraces = db.prepare("UPDATE hojas SET client_key = '' WHERE client_key > '' AND created_at < ?").bind(traceLimit);
  const [inserted] = await db.batch([insert, forgetTraces]);
  const row = inserted.results[0];
  if (row === undefined || typeof row.id !== "number") {
    throw new Error("No se pudo registrar la hoja.");
  }
  return rowToComplaint({ id: row.id, created_at: createdAt, data: JSON.stringify(input), response: null, responded_at: null });
}

/**
 * Hojas registradas por un cliente desde un instante.
 * @param {D1Database} db
 * @param {string} clientKey
 * @param {Date} since
 * @returns {Promise<number>}
 */
export async function countRecent(db, clientKey, since) {
  await ensureSchema(db);
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM hojas WHERE client_key = ? AND created_at > ?")
    .bind(clientKey, since.toISOString())
    .first();
  return row === null ? 0 : Number(row.n);
}

/**
 * Hojas más recientes primero, por páginas.
 * @param {D1Database} db
 * @param {number} limit
 * @param {number | null} [beforeId]  Solo las anteriores a la hoja con este id; null para la primera página.
 * @returns {Promise<Complaint[]>}
 */
export async function listComplaints(db, limit, beforeId = null) {
  await ensureSchema(db);
  const columns = "SELECT id, created_at, data, response, responded_at FROM hojas";
  const statement = beforeId === null
    ? db.prepare(`${columns} ORDER BY id DESC LIMIT ?`).bind(limit)
    : db.prepare(`${columns} WHERE id < ? ORDER BY id DESC LIMIT ?`).bind(beforeId, limit);
  const { results } = await statement.all();
  return results.map((row) => rowToComplaint(/** @type {ComplaintRow} */ (/** @type {unknown} */ (row))));
}

/**
 * Una hoja por su id, o null.
 * @param {D1Database} db
 * @param {number} id
 * @returns {Promise<Complaint | null>}
 */
export async function getComplaint(db, id) {
  await ensureSchema(db);
  const row = await db.prepare("SELECT id, created_at, data, response, responded_at FROM hojas WHERE id = ?").bind(id).first();
  return row === null ? null : rowToComplaint(/** @type {ComplaintRow} */ (/** @type {unknown} */ (row)));
}

/**
 * Registra (o corrige) la respuesta del proveedor.
 * @param {D1Database} db
 * @param {number} id
 * @param {string} response
 * @param {Date} now
 * @returns {Promise<Complaint | null>}
 */
export async function saveResponse(db, id, response, now) {
  await ensureSchema(db);
  await db.prepare("UPDATE hojas SET response = ?, responded_at = ? WHERE id = ?").bind(response, now.toISOString(), id).run();
  return getComplaint(db, id);
}
