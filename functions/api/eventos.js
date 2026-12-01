// @ts-check

/**
 * @file /api/eventos (Cloudflare Pages Function).
 * Responsabilidad única: recibir los avisos anónimos de la tienda (POST,
 * público) y entregar las estadísticas al panel (GET, con la clave de GitHub).
 */

import { guarded } from "../../server/http.js";
import { readStoreStats, recordStoreEvents } from "../../server/stats/stats-api.js";

/** @typedef {{ request: Request, env: import("../../server/stats/stats-api.js").StatsEnv }} Context */

/**
 * @param {Context} context
 * @returns {Promise<Response>}
 */
export function onRequestPost(context) {
  return guarded("eventos", "No se pudo contar.", () => recordStoreEvents(context.request, context.env));
}

/**
 * @param {Context} context
 * @returns {Promise<Response>}
 */
export function onRequestGet(context) {
  return guarded("eventos", "No se pudieron leer las estadísticas. Inténtalo de nuevo en un momento.", () => readStoreStats(context.request, context.env));
}
