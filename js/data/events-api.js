// @ts-check

/**
 * @file Conexión con /api/eventos.
 * Responsabilidad única: avisar al servidor de lo que pasa en la tienda, para
 * las estadísticas (tienda), y leer el informe (panel).
 */

/** @typedef {import("../domain/analytics-events.js").StoreEvent} StoreEvent */
/** @typedef {import("../domain/stats-report.js").StatsReport} StatsReport */

const EVENTS_URL = "/api/eventos";

/**
 * Envía un lote de sucesos. No espera respuesta ni falla: si no llega, esa
 * parte no se cuenta y la tienda sigue igual.
 *
 * Se usa sendBeacon porque el navegador termina el envío aunque la persona
 * cierre la pestaña o salte a WhatsApp justo después.
 * @param {readonly StoreEvent[]} events
 * @returns {void}
 */
export function postEvents(events) {
  if (events.length === 0) {
    return;
  }
  const body = JSON.stringify({ events });
  try {
    if (typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon(EVENTS_URL, body);
      return;
    }
    void fetch(EVENTS_URL, { method: "POST", body, keepalive: true }).catch(() => undefined);
  } catch {
    // Envío bloqueado por el navegador: no pasa nada.
  }
}

/**
 * Mensaje de error de una respuesta JSON.
 * @param {Response} response
 * @returns {Promise<string>}
 */
async function errorMessage(response) {
  try {
    const data = /** @type {{ error?: unknown }} */ (await response.json());
    return typeof data.error === "string" ? data.error : `Error ${response.status}.`;
  } catch {
    return response.status === 404 ? "Las estadísticas solo funcionan en la tienda publicada." : `Error ${response.status}.`;
  }
}

/**
 * @typedef {{ ok: true, report: StatsReport, configured: boolean } | { ok: false, message: string }} StatsResult
 */

/**
 * Informe de los últimos días (panel).
 * @param {string} token  Clave de GitHub del panel.
 * @param {number} days   Días que abarca, hoy incluido.
 * @returns {Promise<StatsResult>}
 */
export async function fetchStoreStats(token, days) {
  try {
    const response = await fetch(`${EVENTS_URL}?dias=${days}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!response.ok) {
      return { ok: false, message: await errorMessage(response) };
    }
    const data = /** @type {{ report: StatsReport, configured: boolean }} */ (await response.json());
    return { ok: true, report: data.report, configured: data.configured };
  } catch {
    return { ok: false, message: "No se pudo conectar con el servidor de estadísticas." };
  }
}
