// @ts-check

/**
 * @file Formato de cifras y textos para la interfaz.
 * Responsabilidad única: presentar importes, valoraciones y plurales como se
 * escriben en Perú.
 *
 * Los importes se escriben a mano y no con Intl.NumberFormat: las mismas
 * tarjetas se dibujan en el navegador y en el servidor (Cloudflare Workers),
 * y el servidor solo trae los datos de idioma del inglés, así que Intl daría
 * allí otro texto. Una prueba comprueba que el resultado coincide con el de
 * Intl para es-PE.
 */

/**
 * Espacio que no se parte: "S/" y la cifra nunca quedan en líneas distintas.
 * Se escribe con su código (U+00A0) y no como carácter: en el editor no se
 * distingue de un espacio normal, y sustituirlo sin querer cambiaría el texto.
 */
const NO_BREAK_SPACE = "\u00a0";

/**
 * Importe en soles con dos decimales, sin separador de miles: "S/ 45.90".
 * Para títulos, descripciones y mensajes (texto corrido).
 * @param {number} cents
 * @returns {string}
 */
export function soles(cents) {
  return `S/ ${(cents / 100).toFixed(2)}`;
}

/**
 * Formatea céntimos como soles para la interfaz: 4590 → "S/ 45.90",
 * 123456 → "S/ 1,234.56" (miles con coma y espacio que no se parte).
 * @param {number} cents
 * @returns {string}
 */
export function formatMoney(cents) {
  const rounded = Math.round(cents);
  const sign = rounded < 0 ? "-" : "";
  const absolute = Math.abs(rounded);
  const whole = String(Math.floor(absolute / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fraction = String(absolute % 100).padStart(2, "0");
  return `${sign}S/${NO_BREAK_SPACE}${whole}.${fraction}`;
}

/**
 * Una cantidad entera con los miles separados por coma, como en los importes:
 * 1284 → "1,284".
 * @param {number} count
 * @returns {string}
 */
export function formatCount(count) {
  return String(Math.round(count)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * Valoración con un decimal y punto, como se escribe en Perú. Igual que los
 * importes, sin Intl: el navegador y el servidor deben escribir lo mismo.
 * @param {number} rating
 * @returns {string} Por ejemplo, "4.7".
 */
export function formatRating(rating) {
  return rating.toFixed(1);
}

/**
 * Texto que lee un lector de pantalla en lugar de las estrellas.
 * @param {number} rating
 * @param {number} [reviews]  Si se omite, no se menciona cuántas reseñas hay.
 * @returns {string} Por ejemplo, "Valoración 4.7 de 5, 12 reseñas".
 */
export function ratingLabel(rating, reviews) {
  const value = `Valoración ${formatRating(rating)} de 5`;
  return reviews === undefined ? value : `${value}, ${pluralize(reviews, "reseña", "reseñas")}`;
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
