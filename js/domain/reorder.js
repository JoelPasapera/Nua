// @ts-check

/**
 * @file Repetir un pedido anterior.
 * Responsabilidad única: decidir, con el catálogo de hoy, qué se puede volver
 * a pedir de un pedido que el cliente ya envió, y resumirlo para ofrecérselo.
 *
 * Un pedido de hace semanas puede traer productos que ya no existen o que
 * están agotados, o más unidades de las que quedan: se ofrece lo que hoy sí
 * se puede llevar, y se dice lo que no. Funciones puras: se prueban en Node.
 */

import { countItems, normalizeCart } from "./cart.js";

/** @typedef {import("../types.js").CartLine} CartLine */
/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("./catalog-repository.js").CatalogRepository} CatalogRepository */
/** @typedef {import("./past-orders.js").PastOrder} PastOrder */

/**
 * Lo que hoy se puede repetir de un pedido.
 * @typedef {Object} ReorderOffer
 * @property {PastOrder} order        El pedido de origen.
 * @property {CartLine[]} lines       Lo que se añadiría a la lista, ya ajustado al catálogo de hoy.
 * @property {Product[]} products     Sus productos, sin repetir, en el orden del pedido.
 * @property {number} units           Unidades que se añadirían.
 * @property {number} missingUnits    Unidades del pedido original que hoy no se pueden llevar.
 */

/**
 * Lo que se puede repetir de un pedido; null si hoy no queda nada de él.
 * @param {PastOrder} order
 * @param {CatalogRepository} repository
 * @param {number} maxPerLine  Máximo de unidades por línea que fija la tienda.
 * @returns {ReorderOffer | null}
 */
export function reorderOffer(order, repository, maxPerLine) {
  const lines = normalizeCart(order.lines, repository, maxPerLine);
  if (lines.length === 0) {
    return null;
  }

  /** @type {Product[]} */
  const products = [];
  for (const line of lines) {
    const product = repository.byId.get(line.productId);
    if (product !== undefined && !products.includes(product)) {
      products.push(product);
    }
  }

  const units = countItems(lines);
  return { order, lines, products, units, missingUnits: countItems(order.lines) - units };
}

/**
 * ¿Lleva ya la lista todo lo que se ofrece repetir (o más)? Entonces no hace
 * falta ofrecerlo: pulsar otra vez duplicaría las cantidades.
 * @param {readonly CartLine[]} cart
 * @param {readonly CartLine[]} offered
 * @returns {boolean}
 */
export function alreadyInList(cart, offered) {
  return offered.every((wanted) => cart.some((line) =>
    line.productId === wanted.productId && line.variantId === wanted.variantId && line.qty >= wanted.qty));
}

/**
 * El pedido más reciente del que aún se puede repetir algo.
 * @param {readonly PastOrder[]} orders  Del más reciente al más antiguo.
 * @param {CatalogRepository} repository
 * @param {number} maxPerLine  Máximo de unidades por línea que fija la tienda.
 * @returns {ReorderOffer | null}
 */
export function latestReorderOffer(orders, repository, maxPerLine) {
  for (const order of orders) {
    const offer = reorderOffer(order, repository, maxPerLine);
    if (offer !== null) {
      return offer;
    }
  }
  return null;
}
