// @ts-check

/**
 * @file Código del pedido en curso y del último cobro en línea.
 * Responsabilidad única: recordar en este navegador
 *   - el código de pedido de la lista actual (el mismo mientras la lista no
 *     cambie, así enviarla dos veces no crea dos pedidos), y
 *   - el código y el total del último cobro abierto en Mercado Pago, para
 *     comprobar al volver que el pago corresponde a ese pedido.
 */

import { isOrderReference, newOrderReference } from "../domain/order-reference.js";

/** @typedef {import("../types.js").CartLine} CartLine */

const LIST_KEY = "nua:v2:order-ref";
const CHECKOUT_KEY = "nua:v2:checkout";

/**
 * Firma de una lista: cambia si cambia cualquier producto, variante o cantidad.
 * @param {readonly CartLine[]} lines
 * @returns {string}
 */
export function cartSignature(lines) {
  return lines
    .map((line) => `${line.productId}/${line.variantId}×${line.qty}`)
    .sort()
    .join(",");
}

/**
 * @param {string} key
 * @returns {Record<string, unknown> | null}
 */
function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    const value = raw === null ? null : JSON.parse(raw);
    return typeof value === "object" && value !== null ? value : null;
  } catch {
    return null;
  }
}

/**
 * @param {string} key
 * @param {unknown} value
 * @returns {void}
 */
function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Sin almacenamiento: el código se regenera en cada carga, sin más problema.
  }
}

/** Código de la última lista mientras el almacenamiento no esté disponible. */
/** @type {{ reference: string, signature: string } | null} */
let memory = null;

/**
 * Código de pedido para la lista actual.
 * @param {readonly CartLine[]} lines
 * @returns {string}
 */
export function referenceForList(lines) {
  const signature = cartSignature(lines);
  const saved = memory ?? readJson(LIST_KEY);
  if (saved !== null && saved.signature === signature && isOrderReference(saved.reference)) {
    return saved.reference;
  }
  memory = { reference: newOrderReference(), signature };
  writeJson(LIST_KEY, memory);
  return memory.reference;
}

/**
 * Último cobro en línea abierto.
 * @typedef {Object} PendingCheckout
 * @property {string} reference
 * @property {number} totalCents
 */

/**
 * @param {PendingCheckout} checkout
 * @returns {void}
 */
export function rememberCheckout(checkout) {
  writeJson(CHECKOUT_KEY, checkout);
}

/**
 * @returns {PendingCheckout | null}
 */
export function readCheckout() {
  const saved = readJson(CHECKOUT_KEY);
  if (saved === null || !isOrderReference(saved.reference) || typeof saved.totalCents !== "number") {
    return null;
  }
  return { reference: saved.reference, totalCents: saved.totalCents };
}

/** @returns {void} */
export function forgetCheckout() {
  try {
    localStorage.removeItem(CHECKOUT_KEY);
  } catch {
    // Nada que borrar.
  }
}
