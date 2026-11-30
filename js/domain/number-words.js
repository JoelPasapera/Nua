// @ts-check

/**
 * @file Importes en letras, como en los documentos comerciales de Perú.
 * Responsabilidad única: escribir un monto en soles con palabras:
 *   18250 céntimos → "CIENTO OCHENTA Y DOS CON 50/100 SOLES".
 * Escrito desde cero; cubre hasta 999 999 999 soles.
 */

const UNITS = Object.freeze([
  "", "UNO", "DOS", "TRES", "CUATRO", "CINCO", "SEIS", "SIETE", "OCHO", "NUEVE",
  "DIEZ", "ONCE", "DOCE", "TRECE", "CATORCE", "QUINCE", "DIECISÉIS", "DIECISIETE", "DIECIOCHO", "DIECINUEVE",
  "VEINTE", "VEINTIUNO", "VEINTIDÓS", "VEINTITRÉS", "VEINTICUATRO", "VEINTICINCO", "VEINTISÉIS", "VEINTISIETE", "VEINTIOCHO", "VEINTINUEVE",
]);

const TENS = Object.freeze(["", "", "", "TREINTA", "CUARENTA", "CINCUENTA", "SESENTA", "SETENTA", "OCHENTA", "NOVENTA"]);

const HUNDREDS = Object.freeze([
  "", "CIENTO", "DOSCIENTOS", "TRESCIENTOS", "CUATROCIENTOS", "QUINIENTOS", "SEISCIENTOS", "SETECIENTOS", "OCHOCIENTOS", "NOVECIENTOS",
]);

/**
 * Número de 0 a 999 en palabras ("" para 0).
 * @param {number} value
 * @returns {string}
 */
function belowThousand(value) {
  if (value === 100) {
    return "CIEN";
  }
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  /** @type {string[]} */
  const parts = [];
  if (hundreds > 0) {
    parts.push(HUNDREDS[hundreds]);
  }
  if (rest > 0 && rest < 30) {
    parts.push(UNITS[rest]);
  } else if (rest >= 30) {
    const unit = rest % 10;
    parts.push(unit === 0 ? TENS[Math.floor(rest / 10)] : `${TENS[Math.floor(rest / 10)]} Y ${UNITS[unit]}`);
  }
  return parts.join(" ");
}

/**
 * Entero en palabras. Ante «mil» y «millón(es)», «uno» se apocopa a «un»
 * (VEINTIÚN MIL, UN MILLÓN), como se escribe en los montos.
 * @param {number} value  Entero entre 0 y 999 999 999.
 * @returns {string}
 */
export function integerToWords(value) {
  if (!Number.isInteger(value) || value < 0 || value > 999_999_999) {
    throw new RangeError("Monto fuera de rango.");
  }
  if (value === 0) {
    return "CERO";
  }
  const millions = Math.floor(value / 1_000_000);
  const thousands = Math.floor((value % 1_000_000) / 1000);
  const rest = value % 1000;

  /** @param {number} group */
  const apocopated = (group) => belowThousand(group).replace(/VEINTIUNO$/, "VEINTIÚN").replace(/UNO$/, "UN");

  /** @type {string[]} */
  const parts = [];
  if (millions === 1) {
    parts.push("UN MILLÓN");
  } else if (millions > 1) {
    parts.push(`${apocopated(millions)} MILLONES`);
  }
  if (thousands === 1) {
    parts.push("MIL");
  } else if (thousands > 1) {
    parts.push(`${apocopated(thousands)} MIL`);
  }
  if (rest > 0) {
    parts.push(belowThousand(rest));
  }
  return parts.join(" ");
}

/**
 * Monto en soles con letras: "CIENTO OCHENTA Y DOS CON 50/100 SOLES".
 * @param {number} cents
 * @returns {string}
 */
export function amountInWords(cents) {
  const soles = Math.floor(cents / 100);
  const centavos = String(cents % 100).padStart(2, "0");
  return `${integerToWords(soles)} CON ${centavos}/100 ${soles === 1 ? "SOL" : "SOLES"}`;
}
