// @ts-check

/**
 * @file Informe de estadísticas de la tienda.
 * Responsabilidad única: la forma del informe que el servidor entrega y el
 * panel dibuja, y cómo se arma a partir de las cuentas guardadas: una fila por
 * día (también los días sin visitas), los pasos hacia el pedido y las listas
 * de «lo más…». Funciones puras: se prueban en Node.
 */

import { addDays } from "./lima-date.js";

/**
 * Cuenta de un dato dentro de un periodo.
 * @typedef {Object} KeyTotal
 * @property {string} key
 * @property {number} count
 * @property {string} lastDay  Último día en que pasó ("2026-11-30").
 */

/**
 * Las cuentas de un periodo tal como salen de la base (server/stats/stats-db.js).
 * @typedef {Object} ReportRows
 * @property {ReadonlyArray<{ day: string, kind: string, count: number }>} daily   Por día y tipo.
 * @property {ReadonlyArray<{ kind: string, key: string, count: number }>} fixed   Entradas y pasos hacia el pedido.
 * @property {readonly KeyTotal[]} viewed      Fichas más abiertas.
 * @property {readonly KeyTotal[]} added       Productos más añadidos a la lista.
 * @property {readonly KeyTotal[]} searches    Búsquedas sin resultado.
 * @property {readonly KeyTotal[]} errors      Fallos de la tienda.
 */

/**
 * Lo que pasó en un día.
 * @typedef {Object} DayStats
 * @property {string} day     "2026-11-30" (día de Lima).
 * @property {number} visits  Veces que alguien abrió la tienda.
 * @property {number} views   Fichas de producto abiertas.
 * @property {number} adds    Productos añadidos a una lista.
 */

/**
 * Por dónde entraron las visitas.
 * @typedef {Object} EntryStats
 * @property {number} portada
 * @property {number} categoria
 * @property {number} producto
 */

/**
 * Cuántas visitas llegaron a cada paso hacia el pedido.
 * @typedef {Object} FunnelStats
 * @property {number} visits      Abrieron la tienda.
 * @property {number} withList    Tuvieron productos en su lista.
 * @property {number} openedList  Abrieron «Mi lista» con productos dentro.
 * @property {number} sentOrder   Enviaron el pedido.
 */

/**
 * Sumas del periodo.
 * @typedef {Object} StatsTotals
 * @property {number} views
 * @property {number} adds
 * @property {number} emptySearches
 * @property {number} errors
 */

/**
 * Informe de un periodo.
 * @typedef {Object} StatsReport
 * @property {number} days         Días que abarca, hoy incluido.
 * @property {string} today        Último día del periodo (día de Lima).
 * @property {DayStats[]} daily    Un elemento por día, del más antiguo al de hoy.
 * @property {EntryStats} entries
 * @property {FunnelStats} funnel
 * @property {StatsTotals} totals
 * @property {KeyTotal[]} topViewed      Dato: id de producto.
 * @property {KeyTotal[]} topAdded       Dato: id de producto.
 * @property {KeyTotal[]} emptySearches  Dato: lo que se buscó.
 * @property {KeyTotal[]} errors         Dato: el mensaje del fallo.
 */

/**
 * Lo que devuelve la base cuando aún no hay nada contado.
 * @type {ReportRows}
 */
export const EMPTY_ROWS = Object.freeze({
  daily: [],
  fixed: [],
  viewed: [],
  added: [],
  searches: [],
  errors: [],
});

/**
 * Los días de un periodo que termina en `today`, del más antiguo al último.
 * @param {string} today  "2026-11-30"
 * @param {number} days
 * @returns {string[]}
 */
export function daysEndingOn(today, days) {
  /** @type {string[]} */
  const list = [];
  for (let back = days - 1; back >= 0; back -= 1) {
    list.push(addDays(today, -back));
  }
  return list;
}

/**
 * Arma el informe de un periodo.
 * @param {ReportRows} rows   Cuentas leídas desde el primer día del periodo.
 * @param {string} today      Último día del periodo.
 * @param {number} days       Días que abarca.
 * @returns {StatsReport}
 */
export function buildReport(rows, today, days) {
  /** @type {Map<string, DayStats>} */
  const byDay = new Map();
  for (const day of daysEndingOn(today, days)) {
    byDay.set(day, { day, visits: 0, views: 0, adds: 0 });
  }

  /** @type {StatsTotals} */
  const totals = { views: 0, adds: 0, emptySearches: 0, errors: 0 };
  for (const row of rows.daily) {
    const stats = byDay.get(row.day);
    if (stats === undefined) {
      // Un día fuera del periodo (el reloj del servidor cambió de día a mitad de la lectura).
      continue;
    }
    if (row.kind === "session") {
      stats.visits += row.count;
    } else if (row.kind === "view") {
      stats.views += row.count;
      totals.views += row.count;
    } else if (row.kind === "add") {
      stats.adds += row.count;
      totals.adds += row.count;
    } else if (row.kind === "search-empty") {
      totals.emptySearches += row.count;
    } else if (row.kind === "error") {
      totals.errors += row.count;
    }
  }

  /**
   * @param {string} kind
   * @param {string} key
   * @returns {number}
   */
  const fixedCount = (kind, key) => {
    const row = rows.fixed.find((item) => item.kind === kind && item.key === key);
    return row === undefined ? 0 : row.count;
  };

  /** @type {EntryStats} */
  const entries = {
    portada: fixedCount("session", "portada"),
    categoria: fixedCount("session", "categoria"),
    producto: fixedCount("session", "producto"),
  };

  return {
    days,
    today,
    daily: [...byDay.values()],
    entries,
    funnel: {
      visits: entries.portada + entries.categoria + entries.producto,
      withList: fixedCount("funnel", "lista"),
      openedList: fixedCount("funnel", "abrir"),
      sentOrder: fixedCount("funnel", "pedido"),
    },
    totals,
    topViewed: [...rows.viewed],
    topAdded: [...rows.added],
    emptySearches: [...rows.searches],
    errors: [...rows.errors],
  };
}
