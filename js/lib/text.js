// @ts-check

/**
 * @file Normalización de texto para búsqueda.
 * Responsabilidad única: convertir texto libre en tokens comparables
 * (minúsculas, sin tildes, sin signos).
 */

/** Marcas diacríticas combinantes que deja NFD (tildes, diéresis…). */
const DIACRITICS = /[̀-ͯ]/g;

/** Todo lo que no sea letra o número separa palabras. */
const SEPARATORS = /[^\p{L}\p{N}]+/u;

/**
 * Palabras demasiado frecuentes para aportar a la búsqueda.
 * Se guardan ya normalizadas.
 */
const STOP_WORDS = new Set(["de", "la", "el", "los", "las", "y", "con", "para", "en", "un", "una", "del", "a", "x"]);

/**
 * Pasa a minúsculas y quita tildes: "Acuarela Ñandú" → "acuarela nandu".
 * La ñ se reduce a n a propósito: quien escribe "nandu" también debe encontrarla.
 * @param {string} value
 * @returns {string}
 */
export function normalizeText(value) {
  return value.normalize("NFD").replace(DIACRITICS, "").toLowerCase();
}

/**
 * Divide texto en tokens normalizados, sin palabras vacías ni repetidos.
 * @param {string} value
 * @returns {string[]}
 */
export function tokenize(value) {
  const tokens = normalizeText(value).split(SEPARATORS);

  /** @type {Set<string>} */
  const unique = new Set();

  for (const token of tokens) {
    if (token.length === 0) {
      continue;
    }
    if (STOP_WORDS.has(token)) {
      continue;
    }
    unique.add(token);
  }

  return [...unique];
}
