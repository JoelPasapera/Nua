// @ts-check

/**
 * @file Código de pedido: "NUA-7K2Q9M".
 * Responsabilidad única: generar y reconocer el código corto que identifica un
 * pedido en WhatsApp, en Mercado Pago y en el panel. Lo usan la tienda (para
 * los pedidos por WhatsApp y Yape) y el servidor (para los cobros en línea).
 */

/** Sin 0/O ni 1/I, que se confunden al dictarlo. 32 símbolos: byte % 32 no sesga. */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Forma válida de un código. */
const PATTERN = /^NUA-[A-HJ-NP-Z2-9]{6}$/;

/**
 * Código nuevo al azar (criptográficamente seguro).
 * @returns {string}
 */
export function newOrderReference() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = "";
  for (const byte of bytes) {
    code += ALPHABET[byte % ALPHABET.length];
  }
  return `NUA-${code}`;
}

/**
 * ¿Tiene forma de código de pedido?
 * @param {unknown} value
 * @returns {value is string}
 */
export function isOrderReference(value) {
  return typeof value === "string" && PATTERN.test(value);
}
