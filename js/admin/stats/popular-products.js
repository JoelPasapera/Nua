// @ts-check

/**
 * @file Los productos más pedidos.
 * Responsabilidad única: sacar, de los pedidos reales registrados en el
 * servidor, la lista ordenada de productos que más se llevan, para la fila
 * «Lo más pedido» de la tienda.
 *
 * Solo cuentan los pedidos pagados o entregados de los últimos meses, y un
 * producto entra cuando lo ha llevado más de un pedido: así una sola compra
 * grande no lo convierte en «lo más pedido». Lo que se publica es el orden de
 * los productos, nunca cuántas unidades se vendieron. Función pura.
 */

import { unitsByProduct } from "../../domain/order-items.js";

/** @typedef {import("../../domain/order-status.js").OrderStatus} OrderStatus */

/**
 * Lo que hace falta saber de un pedido.
 * @typedef {Object} OrderForRanking
 * @property {string} createdAt  Fecha ISO.
 * @property {OrderStatus} status
 * @property {ReadonlyArray<{ id: string, quantity: number }>} items  id: "p001:lavanda".
 */

/** Días hacia atrás que cuentan: lo que se pedía hace un año ya no dice qué se pide hoy. */
export const POPULAR_WINDOW_DAYS = 90;

/** Pedidos distintos que debe tener un producto para entrar. */
export const POPULAR_MIN_ORDERS = 2;

/** Máximo de productos en la lista publicada. */
export const POPULAR_LIMIT = 12;

/** Estados que son una venta de verdad. */
const SOLD = new Set(["pagado", "entregado"]);

/**
 * Ids de los productos más pedidos, del más al menos pedido.
 * Ordena por número de pedidos que lo llevan; a igualdad, por unidades; y a
 * igualdad, por id, para que la lista no cambie sin motivo entre dos cálculos.
 * @param {readonly OrderForRanking[]} orders
 * @param {ReadonlySet<string>} catalogIds  Productos que existen hoy.
 * @param {Date} now
 * @returns {string[]}
 */
export function popularProductIds(orders, catalogIds, now) {
  const since = new Date(now.getTime() - POPULAR_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();

  /** @type {Map<string, { orders: number, units: number }>} */
  const tally = new Map();
  for (const order of orders) {
    if (!SOLD.has(order.status) || order.createdAt < since) {
      continue;
    }
    for (const [productId, units] of unitsByProduct(order.items)) {
      if (!catalogIds.has(productId)) {
        continue;
      }
      const current = tally.get(productId) ?? { orders: 0, units: 0 };
      tally.set(productId, { orders: current.orders + 1, units: current.units + units });
    }
  }

  return [...tally.entries()]
    .filter(([, count]) => count.orders >= POPULAR_MIN_ORDERS)
    .sort(([idA, a], [idB, b]) => b.orders - a.orders || b.units - a.units || idA.localeCompare(idB))
    .slice(0, POPULAR_LIMIT)
    .map(([productId]) => productId);
}
