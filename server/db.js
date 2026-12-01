// @ts-check

/**
 * @file Base de datos de la tienda (Cloudflare D1, SQLite).
 * Responsabilidad única: describir lo que se usa de D1, para que los módulos de
 * pedidos y de reclamos compartan los mismos tipos. La base se enlaza en
 * Cloudflare Pages con el nombre TIENDA_DB (Settings → Bindings → D1 database);
 * cada módulo crea sus tablas si no existen.
 */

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
 * @property {(statements: D1Statement[]) => Promise<Array<{ results: Array<Record<string, unknown>> }>>} batch
 *   Ejecuta varias sentencias seguidas, en una sola ida y vuelta. Devuelve, en el
 *   mismo orden, las filas de cada una (las de un SELECT o las de un RETURNING).
 */

/**
 * Huella anónima de un cliente (IP + día): sirve para limitar envíos sin guardar la IP.
 * @param {Request} request
 * @param {Date} now
 * @param {string} purpose  Distingue el uso ("reclamos", "pedidos").
 * @returns {Promise<string>}
 */
export async function clientKey(request, now, purpose) {
  const ip = request.headers.get("CF-Connecting-IP") ?? "local";
  const data = new TextEncoder().encode(`${ip}|${now.toISOString().slice(0, 10)}|nua-${purpose}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].slice(0, 16).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
