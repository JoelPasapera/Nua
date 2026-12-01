// @ts-check

/**
 * @file El archivo de pedidos ya descontados, listo para guardar.
 * Responsabilidad única: decidir si data/stock-pedidos.json debe guardarse
 * con el catálogo y preparar su contenido. Lo usan las tres formas de guardar
 * del panel (publicar en GitHub, guardar en una carpeta y descargar el ZIP),
 * para que la cuenta viaje siempre con el stock al que corresponde.
 */

import { STOCK_LEDGER_PATH, hasAppliedOrders, serializeLedger } from "./stock-ledger.js";

/** @typedef {import("../admin-state.js").AdminState} AdminState */

/**
 * @param {Pick<AdminState, "settings" | "stockLedger">} state
 * @returns {{ path: string, data: Blob } | null} null si la tienda no usa el stock automático y no hay nada que guardar.
 */
export function stockLedgerFile(state) {
  const worthSaving = state.settings.stock.auto || hasAppliedOrders(state.stockLedger);
  if (!worthSaving) {
    return null;
  }
  return { path: STOCK_LEDGER_PATH, data: new Blob([serializeLedger(state.stockLedger)], { type: "application/json" }) };
}
