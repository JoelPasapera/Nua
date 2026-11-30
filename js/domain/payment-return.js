// @ts-check

/**
 * @file Regreso desde Mercado Pago.
 * Responsabilidad única: leer de la dirección los datos con los que Mercado
 * Pago devuelve al cliente (?pago=…&payment_id=…) y saber cómo limpiarla.
 * Funciones puras, sin DOM.
 *
 * Lo que dice la dirección es solo una pista: el estado real se pregunta
 * siempre al servidor (/api/pago/estado).
 */

import { isOrderReference } from "./order-reference.js";

/**
 * @typedef {Object} PaymentReturn
 * @property {string | null} paymentId  null si el cliente volvió sin pagar.
 * @property {"aprobado" | "pendiente" | "rechazado"} hint
 * @property {string | null} reference
 *   Código del pedido que Mercado Pago devuelve en la dirección (external_reference);
 *   null si no viene o no tiene forma de código. El servidor solo entrega el
 *   detalle del pedido a quien le presenta su código.
 */

/** Parámetros que añade Mercado Pago (y el nuestro), para quitarlos después. */
export const RETURN_PARAMS = Object.freeze([
  "pago", "payment_id", "collection_id", "collection_status", "status", "external_reference",
  "payment_type", "merchant_order_id", "preference_id", "site_id", "processing_mode", "merchant_account_id",
]);

const HINTS = new Set(["aprobado", "pendiente", "rechazado"]);

/**
 * @param {string} search  location.search ("?pago=aprobado&payment_id=123…").
 * @returns {PaymentReturn | null} null si no se viene de un pago.
 */
export function readPaymentReturn(search) {
  const params = new URLSearchParams(search);
  const hint = params.get("pago");
  if (hint === null || !HINTS.has(hint)) {
    return null;
  }
  // Mercado Pago usa payment_id y, en algunos flujos, collection_id. "null" aparece si se canceló.
  const raw = params.get("payment_id") ?? params.get("collection_id") ?? "";
  const paymentId = /^\d{1,20}$/.test(raw) ? raw : null;
  const externalReference = params.get("external_reference");
  const reference = isOrderReference(externalReference) ? externalReference : null;
  return { paymentId, hint: /** @type {PaymentReturn["hint"]} */ (hint), reference };
}

/**
 * La misma dirección sin los datos del pago (conserva la ruta y el #hash).
 * @param {string} href
 * @returns {string}
 */
export function cleanReturnUrl(href) {
  const url = new URL(href);
  for (const name of RETURN_PARAMS) {
    url.searchParams.delete(name);
  }
  return url.href;
}
