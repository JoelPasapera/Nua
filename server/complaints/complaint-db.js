// @ts-check

/**
 * @file Almacén de hojas de reclamación en Cloudflare D1 (SQLite).
 * Responsabilidad única: crear la tabla si no existe, guardar hojas nuevas con
 * número correlativo, listarlas, registrar la respuesta del proveedor y
 * contar envíos recientes de un mismo cliente (para frenar el spam).
 *
 * La base se enlaza en Cloudflare Pages con el nombre RECLAMOS_DB
 * (Settings → Bindings → D1 database). La tabla se crea sola.
 */

import { complaintNumber } from "../../js/domain/complaint.js";

/** @typedef {import("../../js/domain/complaint.js").ComplaintInput} ComplaintInput */
/** @typedef {import("../../js/domain/complaint.js").Complaint} Complaint */

/**
 * Lo que se usa de una sentencia preparada de D1.
 * @typedef {Object} D1Statement
 * @property {(...values: unknown[]) => D1Statement} bind
 * @property {<T = Record<string, unknown>>() => Promise<T | null>} first
 * @property {<T = Record<string, unknown>>() => Promise<{ results: T[] }>} all
 * @property {() => Promise<unknown>} run
 */

/**
 * Lo que se usa de una base D1.
 * @typedef {Object} D1Database
 * @property {(sql: string) => D1Statement} prepare
 * @property {(statements: D1Statement[]) => Promise<unknown>} batch
 */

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
  const row = await db
    .prepare("INSERT INTO hojas (created_at, data, client_key) VALUES (?, ?, ?) RETURNING id")
    .bind(createdAt, JSON.stringify(input), clientKey)
    .first();
  if (row === null || typeof row.id !== "number") {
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
 * Hojas más recientes primero.
 * @param {D1Database} db
 * @param {number} limit
 * @returns {Promise<Complaint[]>}
 */
export async function listComplaints(db, limit) {
  await ensureSchema(db);
  const { results } = await db
    .prepare("SELECT id, created_at, data, response, responded_at FROM hojas ORDER BY id DESC LIMIT ?")
    .bind(limit)
    .all();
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
