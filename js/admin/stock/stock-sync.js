// @ts-check

/**
 * @file Cuadra el stock del panel con los pedidos.
 * Responsabilidad única: cada vez que el panel lee los pedidos del servidor,
 * aplicar al catálogo que se está editando los descuentos y devoluciones que
 * falten (js/admin/stock/stock-ledger.js) y decir qué se hizo.
 *
 * Solo actúa si el dueño activó «Stock automático» en «Datos de la tienda».
 * Los cambios quedan como cualquier otra edición: hay que publicarlos para
 * que la tienda los muestre.
 */

import { orderKey, reconcileStock } from "./stock-ledger.js";

/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../../data/orders-api.js").OrderView} OrderView */
/** @typedef {import("./stock-ledger.js").StockMove} StockMove */
/** @typedef {import("./stock-ledger.js").OrderForStock} OrderForStock */

/** Huellas ya calculadas: el código de un pedido no cambia. */
/** @type {Map<string, string>} */
const knownKeys = new Map();

/**
 * Huella del código de un pedido, recordada entre llamadas.
 * @param {string} reference
 * @returns {Promise<string>}
 */
async function keyOf(reference) {
  let key = knownKeys.get(reference);
  if (key === undefined) {
    key = await orderKey(reference);
    knownKeys.set(reference, key);
  }
  return key;
}

/**
 * ¿Está activo el stock automático?
 * @param {AdminStore} admin
 * @returns {boolean}
 */
export function stockIsAutomatic(admin) {
  const { stock } = admin.store.getState().settings;
  return stock.auto && stock.since !== null;
}

/**
 * Códigos de los pedidos cuyo stock ya está descontado en el catálogo que se edita.
 * @param {AdminStore} admin
 * @param {readonly OrderView[]} orders
 * @returns {Promise<Set<string>>}
 */
export async function ordersWithStockTaken(admin, orders) {
  /** @type {Set<string>} */
  const taken = new Set();
  for (const order of orders) {
    const key = await keyOf(order.reference);
    // Se lee el estado después de cada espera: pudo cambiar mientras se calculaba la huella.
    if (admin.store.getState().stockLedger.applied[key] !== undefined) {
      taken.add(order.reference);
    }
  }
  return taken;
}

/**
 * Descuenta del stock los pedidos pagados o entregados que falten y devuelve
 * los que se cancelaron. Se puede llamar las veces que haga falta: cada pedido
 * se descuenta una sola vez.
 * @param {AdminStore} admin
 * @param {readonly OrderView[]} orders  Los pedidos tal como los devuelve el servidor.
 * @param {Date} [now]
 * @returns {Promise<StockMove[]>} Lo que se hizo; vacío si no había nada pendiente o la función está apagada.
 */
export async function syncStockWithOrders(admin, orders, now = new Date()) {
  if (!stockIsAutomatic(admin)) {
    return [];
  }

  /** @type {OrderForStock[]} */
  const forStock = [];
  for (const order of orders) {
    forStock.push({
      key: await keyOf(order.reference),
      reference: order.reference,
      createdAt: order.createdAt,
      status: order.status,
      items: order.items,
    });
  }

  // A partir de aquí todo es síncrono: se lee el estado, se calcula y se aplica sin esperas de por medio.
  const state = admin.store.getState();
  const since = state.settings.stock.since;
  if (since === null) {
    return [];
  }
  const result = reconcileStock(state.products, state.stockLedger, forStock, { since, now });
  const changed = result.products !== state.products || result.ledger !== state.stockLedger;
  if (changed) {
    admin.applyStockMoves(result.products, result.ledger);
  }
  return result.moves;
}
