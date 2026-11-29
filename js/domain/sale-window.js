// @ts-check

/**
 * @file Ofertas con fecha de fin.
 * Responsabilidad única: decidir si una oferta sigue vigente y cuál es el
 * precio que vale en este momento. Funciones puras, sin DOM ni red.
 *
 * La usan la tienda (al cargar el catálogo), el servidor de pagos (al cobrar)
 * y la página para compartir: así, pasada la fecha, todos vuelven al precio
 * normal a la vez y nunca se cobra distinto de lo que se muestra.
 *
 * Las fechas son días de Lima (UTC−5, sin horario de verano): una oferta
 * «hasta el 6 de diciembre» vale hasta las 23:59:59 de ese día en Perú.
 */

/** Diferencia horaria de Perú, fija todo el año. */
const LIMA_OFFSET = "-05:00";
const LIMA_OFFSET_MS = -5 * 60 * 60 * 1000;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const WEEKDAYS = Object.freeze(["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"]);
const MONTHS = Object.freeze([
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]);

/**
 * Precio con su posible oferta, tal como está en el catálogo.
 * @typedef {Object} PriceFields
 * @property {number} price          Céntimos (el de oferta, si la hay).
 * @property {number} [compareAt]    Céntimos (el normal, tachado).
 * @property {string} [saleEndsAt]   Último día de la oferta, "AAAA-MM-DD" en Lima.
 */

/**
 * ¿Es una fecha "AAAA-MM-DD" real (no "2026-02-31")?
 * @param {unknown} value
 * @returns {value is string}
 */
export function isValidDate(value) {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const probe = new Date(Date.UTC(year, month - 1, day));
  return probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
}

/**
 * Último instante de un día de Lima, en milisegundos.
 * @param {string} date "AAAA-MM-DD"
 * @returns {number}
 */
export function saleEndInstant(date) {
  return Date.parse(`${date}T23:59:59.999${LIMA_OFFSET}`);
}

/**
 * La fecha de hoy en Lima, "AAAA-MM-DD".
 * @param {Date} [now]
 * @returns {string}
 */
export function todayInLima(now = new Date()) {
  return new Date(now.getTime() + LIMA_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Suma días a una fecha "AAAA-MM-DD".
 * @param {string} date
 * @param {number} days
 * @returns {string}
 */
export function addDays(date, days) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/**
 * ¿Sigue vigente la oferta? Sin fecha de fin, sí (dura hasta que se quite a mano).
 * @param {string | undefined} saleEndsAt
 * @param {Date} [now]
 * @returns {boolean}
 */
export function isSaleActive(saleEndsAt, now = new Date()) {
  if (saleEndsAt === undefined) {
    return true;
  }
  return now.getTime() <= saleEndInstant(saleEndsAt);
}

/**
 * Precio que vale ahora. Si la oferta venció, vuelve el precio normal y desaparece la oferta.
 * No modifica el objeto recibido.
 * @param {PriceFields} fields
 * @param {Date} [now]
 * @returns {PriceFields}
 */
export function effectivePrice(fields, now = new Date()) {
  const hasOffer = fields.compareAt !== undefined && fields.compareAt > fields.price;
  if (!hasOffer) {
    return { price: fields.price };
  }
  if (!isSaleActive(fields.saleEndsAt, now)) {
    return { price: /** @type {number} */ (fields.compareAt) };
  }
  /** @type {PriceFields} */
  const result = { price: fields.price, compareAt: fields.compareAt };
  if (fields.saleEndsAt !== undefined) {
    result.saleEndsAt = fields.saleEndsAt;
  }
  return result;
}

/**
 * "domingo 6 de diciembre"
 * @param {string} date "AAAA-MM-DD"
 * @returns {string}
 */
export function formatSaleEnd(date) {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return `${WEEKDAYS[weekday]} ${day} de ${MONTHS[month - 1]}`;
}
