// @ts-check

/**
 * @file Formato de cifras y textos para la interfaz.
 * Responsabilidad única: presentar importes, valoraciones y plurales en es-PE.
 */

/** Se crea una vez: construir un Intl.NumberFormat es caro. */
const MONEY = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
  minimumFractionDigits: 2,
});

const DECIMAL = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 1, minimumFractionDigits: 1 });

/**
 * Formatea céntimos como soles: 4590 → "S/ 45.90".
 * @param {number} cents
 * @returns {string}
 */
export function formatMoney(cents) {
  return MONEY.format(cents / 100);
}

/**
 * @param {number} rating
 * @returns {string} Por ejemplo, "4,7".
 */
export function formatRating(rating) {
  return DECIMAL.format(rating);
}

/**
 * Elige singular o plural según la cantidad e incluye el número.
 * @param {number} count
 * @param {string} singular
 * @param {string} plural
 * @returns {string} Por ejemplo, "3 productos".
 */
export function pluralize(count, singular, plural) {
  const word = count === 1 ? singular : plural;
  return `${count} ${word}`;
}

/**
 * Porcentaje de descuento entero entre el precio anterior y el actual.
 * @param {number} price
 * @param {number} compareAt
 * @returns {number} Por ejemplo, 20 para un 20 %.
 */
export function discountPercent(price, compareAt) {
  if (compareAt <= price) {
    return 0;
  }
  return Math.round((1 - price / compareAt) * 100);
}
