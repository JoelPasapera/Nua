// @ts-check

/**
 * @file Formato de importes para los textos del servidor.
 * Responsabilidad única: escribir céntimos como "S/ 39.90".
 */

/**
 * @param {number} cents
 * @returns {string}
 */
export function formatMoneyCents(cents) {
  return `S/ ${(cents / 100).toFixed(2)}`;
}
