// @ts-check

/**
 * @file Importes en los campos del panel.
 * Responsabilidad única: pasar de lo que se escribe en un campo («12,90») a
 * céntimos, y de céntimos a lo que se muestra en el campo («12.90»).
 * Lo usan el formulario del producto y el editor de variantes.
 */

/**
 * Lee un precio escrito en soles ("12,90" o "12.90") y lo pasa a céntimos.
 * @param {string} text
 * @returns {number | null} null si está vacío o no es un número válido.
 */
export function parseSoles(text) {
  const clean = text.trim().replace(/\s/g, "").replace("S/", "").replace(",", ".");
  if (clean === "") {
    return null;
  }
  const value = Number(clean);
  if (!Number.isFinite(value) || value < 0) {
    return null;
  }
  return Math.round(value * 100);
}

/**
 * @param {number} cents
 * @returns {string} "12.90"
 */
export function centsToInput(cents) {
  return (cents / 100).toFixed(2);
}
