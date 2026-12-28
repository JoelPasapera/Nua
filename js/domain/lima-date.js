// @ts-check

/**
 * @file Fechas del calendario de Lima.
 * Responsabilidad única: manejar días "AAAA-MM-DD" tal como caen en Perú
 * (UTC−5 todo el año, sin horario de verano), sin depender de la zona horaria
 * del equipo ni del servidor. Las ofertas, los plazos del Libro de
 * Reclamaciones y las cotizaciones cuentan días de Lima con estas funciones.
 * Funciones puras.
 */

/** Diferencia de Lima con UTC, en milisegundos. */
export const LIMA_OFFSET_MS = -5 * 60 * 60 * 1000;

/** La misma diferencia como sufijo ISO, para construir instantes ("…T23:59:59-05:00"). */
export const LIMA_OFFSET = "-05:00";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * La fecha de Lima de un instante (por defecto, hoy), "AAAA-MM-DD".
 * @param {Date} [instant]
 * @returns {string}
 */
export function limaDate(instant = new Date()) {
  return new Date(instant.getTime() + LIMA_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * La hora de Lima de un instante (por defecto, ahora), "HH:MM" en 24 horas.
 * @param {Date} [instant]
 * @returns {string}
 */
export function limaTime(instant = new Date()) {
  return new Date(instant.getTime() + LIMA_OFFSET_MS).toISOString().slice(11, 16);
}

/**
 * Suma días de calendario a una fecha "AAAA-MM-DD".
 * @param {string} date
 * @param {number} days
 * @returns {string}
 */
export function addDays(date, days) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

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
