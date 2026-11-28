// @ts-check

/**
 * @file Fechas estimadas de entrega.
 * Responsabilidad única: convertir un plazo en días hábiles en fechas concretas
 * ("entre el martes 24 y el jueves 26 de noviembre"). Funciones puras.
 *
 * Días hábiles: de lunes a sábado (los envíos no salen ni llegan en domingo).
 * Los pedidos después de la hora de corte cuentan desde el día siguiente.
 */

/** Hora local (0–23) a partir de la cual el pedido sale al día siguiente. */
export const CUTOFF_HOUR = 14;

/** Plazos por zona, en días hábiles [mínimo, máximo]. */
export const DELIVERY_WINDOWS = Object.freeze({
  lima: /** @type {[number, number]} */ ([1, 2]),
  callao: /** @type {[number, number]} */ ([1, 2]),
  provincias: /** @type {[number, number]} */ ([3, 6]),
});

const SUNDAY = 0;

/**
 * Nombres propios en lugar de Intl para controlar el texto exacto: según el
 * navegador, Intl abrevia con o sin punto y con mayúscula ("Nov.").
 */
const WEEKDAYS = Object.freeze(["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"]);
const MONTHS = Object.freeze([
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]);

/**
 * Suma días hábiles (lunes a sábado) a una fecha. No modifica la original.
 * @param {Date} start
 * @param {number} days
 * @returns {Date}
 */
export function addBusinessDays(start, days) {
  const result = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  let added = 0;

  while (added < days) {
    result.setDate(result.getDate() + 1);
    if (result.getDay() !== SUNDAY) {
      added += 1;
    }
  }

  return result;
}

/**
 * Rango de entrega para una zona.
 * @param {import("../types.js").ShippingZone} zone
 * @param {Date} now
 * @returns {{ from: Date, to: Date }}
 */
export function deliveryRange(zone, now) {
  const [min, max] = DELIVERY_WINDOWS[zone];
  // Pasada la hora de corte (o en domingo), el reloj empieza un día hábil después.
  const lateOrder = now.getHours() >= CUTOFF_HOUR || now.getDay() === SUNDAY;
  const extra = lateOrder ? 1 : 0;

  return {
    from: addBusinessDays(now, min + extra),
    to: addBusinessDays(now, max + extra),
  };
}

/**
 * @param {Date} date
 * @returns {string} Por ejemplo, "martes 24".
 */
function dayLabel(date) {
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()}`;
}

/**
 * "entre el martes 24 y el miércoles 25 de noviembre"
 * @param {{ from: Date, to: Date }} range
 * @returns {string}
 */
export function formatDeliveryRange(range) {
  const sameMonth = range.from.getMonth() === range.to.getMonth();
  const toMonth = MONTHS[range.to.getMonth()];

  if (sameMonth) {
    return `entre el ${dayLabel(range.from)} y el ${dayLabel(range.to)} de ${toMonth}`;
  }
  return `entre el ${dayLabel(range.from)} de ${MONTHS[range.from.getMonth()]} y el ${dayLabel(range.to)} de ${toMonth}`;
}
