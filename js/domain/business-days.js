// @ts-check

/**
 * @file Días hábiles en Perú.
 * Responsabilidad única: contar días hábiles (lunes a viernes que no son
 * feriado nacional) sobre fechas del calendario de Lima, para calcular el
 * plazo de respuesta del Libro de Reclamaciones (15 días hábiles).
 *
 * Las fechas son cadenas "AAAA-MM-DD" (fecha de Lima, UTC−5 todo el año, sin
 * horario de verano) y se operan como días UTC para no depender de la zona
 * horaria del equipo.
 *
 * No incluye los «días no laborables» que el Gobierno declara cada año por
 * decreto (solo para el sector público): el plazo calculado puede quedar uno
 * o dos días antes del real, nunca después, que es lo seguro.
 */

/** Diferencia de Lima con UTC, en milisegundos (UTC−5). */
const LIMA_OFFSET_MS = -5 * 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Feriados nacionales de fecha fija ("MM-DD"), según la ley vigente (16 al año con Semana Santa). */
const FIXED_HOLIDAYS = Object.freeze([
  "01-01", // Año Nuevo
  "05-01", // Día del Trabajo
  "06-07", // Batalla de Arica y Día de la Bandera
  "06-29", // San Pedro y San Pablo
  "07-23", // Día de la Fuerza Aérea del Perú
  "07-28", // Fiestas Patrias
  "07-29", // Fiestas Patrias
  "08-06", // Batalla de Junín
  "08-30", // Santa Rosa de Lima
  "10-08", // Combate de Angamos
  "11-01", // Todos los Santos
  "12-08", // Inmaculada Concepción
  "12-09", // Batalla de Ayacucho
  "12-25", // Navidad
]);

/**
 * "AAAA-MM-DD" de un número de día UTC.
 * @param {number} ms
 * @returns {string}
 */
function toIsoDate(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Milisegundos UTC del inicio de un día "AAAA-MM-DD".
 * @param {string} isoDate
 * @returns {number}
 */
function fromIsoDate(isoDate) {
  return Date.parse(`${isoDate}T00:00:00Z`);
}

/**
 * Fecha de Lima de un instante.
 * @param {Date} instant
 * @returns {string}
 */
export function limaDate(instant) {
  return toIsoDate(instant.getTime() + LIMA_OFFSET_MS);
}

/**
 * Fecha "AAAA-MM-DD" más `days` días de calendario.
 * @param {string} isoDate
 * @param {number} days
 * @returns {string}
 */
export function addDays(isoDate, days) {
  return toIsoDate(fromIsoDate(isoDate) + days * DAY_MS);
}

/**
 * Domingo de Pascua de un año (algoritmo anónimo gregoriano de Meeus/Jones/Butcher).
 * @param {number} year
 * @returns {string} "AAAA-MM-DD"
 */
export function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Feriados ya calculados, por año. */
/** @type {Map<number, ReadonlySet<string>>} */
const holidayCache = new Map();

/**
 * Feriados nacionales de un año, como fechas "AAAA-MM-DD".
 * @param {number} year
 * @returns {ReadonlySet<string>}
 */
export function peruHolidays(year) {
  const cached = holidayCache.get(year);
  if (cached !== undefined) {
    return cached;
  }
  const easter = fromIsoDate(easterSunday(year));
  const holidays = new Set(FIXED_HOLIDAYS.map((monthDay) => `${year}-${monthDay}`));
  holidays.add(toIsoDate(easter - 3 * DAY_MS)); // Jueves Santo
  holidays.add(toIsoDate(easter - 2 * DAY_MS)); // Viernes Santo
  holidayCache.set(year, holidays);
  return holidays;
}

/**
 * ¿Es día hábil? (lunes a viernes y no feriado nacional)
 * @param {string} isoDate
 * @returns {boolean}
 */
export function isBusinessDay(isoDate) {
  const weekday = new Date(fromIsoDate(isoDate)).getUTCDay();
  if (weekday === 0 || weekday === 6) {
    return false;
  }
  return !peruHolidays(Number(isoDate.slice(0, 4))).has(isoDate);
}

/**
 * Fecha en que vence un plazo de `days` días hábiles contados desde el día
 * siguiente a `startDate` (así se computan los plazos administrativos).
 * @param {string} startDate  "AAAA-MM-DD"
 * @param {number} days
 * @returns {string}
 */
export function addBusinessDays(startDate, days) {
  let cursor = fromIsoDate(startDate);
  let counted = 0;
  while (counted < days) {
    cursor += DAY_MS;
    if (isBusinessDay(toIsoDate(cursor))) {
      counted += 1;
    }
  }
  return toIsoDate(cursor);
}

/**
 * Días hábiles que faltan desde `today` (excluido) hasta `dueDate` (incluido).
 * 0 si vence hoy; negativo si ya venció (cuántos días hábiles de retraso).
 * @param {string} today
 * @param {string} dueDate
 * @returns {number}
 */
export function businessDaysUntil(today, dueDate) {
  if (today === dueDate) {
    return 0;
  }
  const forward = today < dueDate;
  const [from, to] = forward ? [today, dueDate] : [dueDate, today];
  let cursor = fromIsoDate(from);
  const end = fromIsoDate(to);
  let count = 0;
  while (cursor < end) {
    cursor += DAY_MS;
    if (isBusinessDay(toIsoDate(cursor))) {
      count += 1;
    }
  }
  return forward ? count : -count;
}
