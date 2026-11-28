// @ts-check

/**
 * @file Validación del formulario de pedido y creación del pedido.
 * Responsabilidad única: decidir si unos datos de compra son válidos y
 * construir el objeto Order. No toca el DOM.
 */

import { shippingRuleFor } from "./pricing.js";

/** @typedef {import("../types.js").CheckoutData} CheckoutData */
/** @typedef {import("../types.js").CartLine} CartLine */
/** @typedef {import("../types.js").CartSummary} CartSummary */
/** @typedef {import("../types.js").Order} Order */

/** @typedef {Partial<Record<keyof CheckoutData, string>>} CheckoutErrors */

/** Validación de correo práctica (no RFC completa): algo@algo.dominio */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Celular peruano: 9 dígitos empezando por 9, con espacios o guiones opcionales. */
const PERU_MOBILE = /^9\d{8}$/;

/**
 * Valida los datos. Devuelve un objeto vacío si todo está bien.
 * Los mensajes dicen qué falta y cómo arreglarlo.
 * @param {CheckoutData} data
 * @returns {CheckoutErrors}
 */
export function validateCheckout(data) {
  /** @type {CheckoutErrors} */
  const errors = {};

  const nameWords = data.fullName.trim().split(/\s+/).filter((word) => word.length > 0);
  if (nameWords.length < 2) {
    errors.fullName = "Escribe tu nombre y apellido.";
  }

  if (!EMAIL.test(data.email.trim())) {
    errors.email = "Escribe un correo válido, por ejemplo nombre@correo.com.";
  }

  const digits = data.phone.replace(/[\s-]/g, "");
  if (!PERU_MOBILE.test(digits)) {
    errors.phone = "Escribe un celular de 9 dígitos que empiece por 9.";
  }

  if (data.district.trim().length < 3) {
    errors.district = "Indica tu distrito o ciudad.";
  }

  if (data.address.trim().length < 6) {
    errors.address = "Escribe la dirección completa, con número.";
  }

  if (data.payment === "contraentrega" && !shippingRuleFor(data.zone).cashOnDelivery) {
    errors.payment = "El pago contra entrega solo está disponible en Lima y Callao.";
  }

  if (!data.acceptTerms) {
    errors.acceptTerms = "Necesitamos que aceptes las condiciones de venta.";
  }

  return errors;
}

/**
 * Identificador legible y difícil de repetir: NU-AAMMDD-XXXX.
 * Usa crypto.getRandomValues cuando existe.
 * @param {Date} date
 * @returns {string}
 */
export function createOrderId(date) {
  const yy = String(date.getFullYear()).slice(2);
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");

  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin 0/O ni 1/I, que se confunden
  const bytes = new Uint8Array(4);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  let suffix = "";
  for (const byte of bytes) {
    suffix += alphabet[byte % alphabet.length];
  }

  return `NU-${yy}${mm}${dd}-${suffix}`;
}

/**
 * Construye el pedido confirmado.
 * @param {readonly CartLine[]} lines
 * @param {CartSummary} summary
 * @param {CheckoutData} customer
 * @param {Date} [now]
 * @returns {Order}
 */
export function createOrder(lines, summary, customer, now = new Date()) {
  return {
    id: createOrderId(now),
    createdAt: now.toISOString(),
    lines: lines.map((line) => ({ ...line })),
    summary,
    customer: { ...customer, phone: customer.phone.replace(/[\s-]/g, "") },
  };
}
