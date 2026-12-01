// @ts-check

/**
 * @file Pedidos que este cliente ya envió.
 * Responsabilidad única: la lista de los últimos pedidos enviados desde este
 * navegador (qué productos y cuántos), para poder repetirlos con un toque.
 *
 * Forma parte del estado de la tienda (js/types.js) y se guarda en el propio
 * navegador (js/state/persistence.js): nada sale del teléfono del cliente.
 * Solo lleva lo que ya estaba en «Mi lista», con el código del pedido y la
 * fecha. Funciones puras: se prueban en Node.
 */

/** @typedef {import("../types.js").CartLine} CartLine */

/**
 * Un pedido enviado.
 * @typedef {Object} PastOrder
 * @property {string} reference   Código del pedido ("NUA-7K2Q9M").
 * @property {number} sentAt      Momento del envío (ms).
 * @property {CartLine[]} lines   Lo que llevaba.
 */

/** Cuántos pedidos se recuerdan: para repetir basta el último; los demás son margen por si ese ya no se puede. */
export const PAST_ORDERS_KEPT = 5;

/**
 * @param {unknown} value
 * @returns {value is CartLine}
 */
function isCartLine(value) {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const line = /** @type {Record<string, unknown>} */ (value);
  return typeof line.productId === "string"
    && typeof line.variantId === "string"
    && Number.isInteger(line.qty)
    && /** @type {number} */ (line.qty) > 0;
}

/**
 * Lee lo guardado con tolerancia: lo que no tenga la forma esperada se descarta.
 * @param {unknown} value
 * @returns {PastOrder[]}
 */
export function parsePastOrders(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  /** @type {PastOrder[]} */
  const orders = [];
  for (const item of value) {
    const record = typeof item === "object" && item !== null ? /** @type {Record<string, unknown>} */ (item) : null;
    if (record === null || typeof record.reference !== "string" || typeof record.sentAt !== "number" || !Array.isArray(record.lines)) {
      continue;
    }
    const lines = record.lines.filter(isCartLine).map((line) => ({ productId: line.productId, variantId: line.variantId, qty: line.qty }));
    if (lines.length > 0) {
      orders.push({ reference: record.reference, sentAt: record.sentAt, lines });
    }
  }
  return orders.slice(0, PAST_ORDERS_KEPT);
}

/**
 * La lista de pedidos tras enviar uno.
 *
 * El más reciente va primero. Reenviar la misma lista (mismo código) no crea
 * otro pedido: sustituye al anterior, con lo que lleva ahora. Si no cambia
 * nada, devuelve la misma lista (el estado de la tienda no se toca).
 * @param {readonly PastOrder[]} saved
 * @param {PastOrder} sent
 * @returns {readonly PastOrder[]}
 */
export function withSentOrder(saved, sent) {
  if (sent.lines.length === 0) {
    return saved;
  }
  const previous = saved[0];
  const isSameAsLatest = previous !== undefined
    && previous.reference === sent.reference
    && JSON.stringify(previous.lines) === JSON.stringify(sent.lines);
  if (isSameAsLatest) {
    return saved;
  }
  const others = saved.filter((order) => order.reference !== sent.reference);
  return [sent, ...others].slice(0, PAST_ORDERS_KEPT);
}
