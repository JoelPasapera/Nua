// @ts-check

/**
 * @file Lógica de /api/eventos.
 * Responsabilidad única: contar lo que la tienda avisa que pasó (POST, público)
 * y entregar el informe al panel (GET, con la clave de GitHub).
 *
 * No se guarda nada de quien visita: ni dirección, ni cookie, ni identificador.
 * De cada suceso queda un tipo, un dato corto y «uno más hoy».
 */

import { looksAutomated, normalizeBatch } from "../../js/domain/analytics-events.js";
import { addDays, limaDate } from "../../js/domain/lima-date.js";
import { buildReport, EMPTY_ROWS } from "../../js/domain/stats-report.js";
import { requireAdmin } from "../admin-auth.js";
import { fail, json, readSmallJson } from "../http.js";
import { forgetOldCounters, readReportRows, recordEvents } from "./stats-db.js";

/**
 * Variables que usa esta ruta.
 * @typedef {Object} StatsEnv
 * @property {import("../db.js").D1Database} [TIENDA_DB]
 * @property {string} [GITHUB_API_URL]  Solo para pruebas locales con un GitHub simulado.
 */

/** Tamaño máximo de un envío: veinte sucesos cortos caben de sobra. */
export const MAX_BODY_BYTES = 4096;

/** Días del informe si no se pide otra cosa. */
export const DEFAULT_DAYS = 30;

/** Periodo más largo que se puede pedir. */
export const MAX_DAYS = 366;

/**
 * ¿La petición sale de la propia tienda? Un navegador dice desde dónde llama:
 * así otra web no puede poner a contar a sus visitantes en esta tienda.
 * @param {Request} request
 * @returns {boolean}
 */
export function comesFromStore(request) {
  const site = request.headers.get("Sec-Fetch-Site");
  if (site !== null) {
    return site === "same-origin";
  }
  const origin = request.headers.get("Origin");
  if (origin !== null) {
    return origin === new URL(request.url).origin;
  }
  // Un navegador antiguo que no manda ninguna de las dos cabeceras.
  return true;
}

/**
 * POST /api/eventos: cuenta un envío de la tienda. Responde vacío: quien
 * avisa no espera nada.
 * @param {Request} request
 * @param {StatsEnv} env
 * @param {Date} [now]
 * @returns {Promise<Response>}
 */
export async function recordStoreEvents(request, env, now = new Date()) {
  if (!comesFromStore(request)) {
    return fail("Las estadísticas solo se reciben desde la tienda.", 403);
  }
  const body = await readSmallJson(request, MAX_BODY_BYTES);
  if (typeof body !== "object" || body === null) {
    return fail("Envío no válido.", 400);
  }

  const events = normalizeBatch(/** @type {Record<string, unknown>} */ (body).events);
  const isPerson = !looksAutomated(request.headers.get("User-Agent") ?? "");
  if (env.TIENDA_DB !== undefined && isPerson && events.length > 0) {
    await recordEvents(env.TIENDA_DB, events, now);
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

/**
 * Días pedidos en "?dias=30".
 * @param {URL} url
 * @returns {number}
 */
export function requestedDays(url) {
  const days = Number(url.searchParams.get("dias") ?? "");
  const isValid = Number.isInteger(days) && days >= 1 && days <= MAX_DAYS;
  return isValid ? days : DEFAULT_DAYS;
}

/**
 * GET /api/eventos?dias=30: el informe del periodo, solo para el dueño.
 * @param {Request} request
 * @param {StatsEnv} env
 * @param {typeof fetch} [fetcher]
 * @param {Date} [now]
 * @returns {Promise<Response>}
 */
export async function readStoreStats(request, env, fetcher, now = new Date()) {
  const denied = await requireAdmin(request, env, fetcher);
  if (denied !== null) {
    return denied;
  }
  const days = requestedDays(new URL(request.url));
  const today = limaDate(now);
  const db = env.TIENDA_DB;
  if (db === undefined) {
    return json({ configured: false, report: buildReport(EMPTY_ROWS, today, days) });
  }

  // Abrir el informe es también el momento de soltar lo que ya es muy viejo.
  await forgetOldCounters(db, now);
  const rows = await readReportRows(db, addDays(today, -(days - 1)));
  return json({ configured: true, report: buildReport(rows, today, days) });
}
