// @ts-check

/**
 * @file Palabras que describen un producto, y su raíz.
 * Responsabilidad única: sacar de un texto las palabras que dicen algo
 * ("Jabón de avena 90 g" → jabon, avena) y reducir singular y plural a una
 * misma raíz, para poder comparar nombres escritos de formas distintas.
 *
 * No pretende ser un análisis del idioma: basta con que dos formas de la misma
 * palabra den lo mismo. Lo usan la revisión del catálogo y el reparto de fotos
 * por nombre de archivo.
 */

import { normalizeText } from "./text.js";

/** Palabras que no dicen nada del producto (ya sin tildes). */
const FILLER_WORDS = new Set(["de", "del", "la", "las", "el", "los", "en", "con", "para", "por", "sin", "un", "una", "uno", "y", "al", "x", "und", "pack"]);

/** Una palabra con menos letras no describe un producto ("ml", "kg", "x"). */
const MIN_WORD_LENGTH = 3;

/**
 * Trozos de un texto separados por todo lo que no sea letra o cifra, en
 * minúsculas y sin tildes: "Jabón 90 g" → ["jabon", "90", "g"].
 * @param {string} text
 * @returns {string[]}
 */
export function wordsOf(text) {
  return normalizeText(text).split(/[^a-z0-9]+/).filter((word) => word !== "");
}

/**
 * Palabras de un texto que describen un producto: sin palabras vacías, sin
 * cifras ni unidades.
 * @param {string} text
 * @returns {string[]}
 */
export function describingWords(text) {
  return wordsOf(text).filter((word) => word.length >= MIN_WORD_LENGTH && !/\d/.test(word) && !FILLER_WORDS.has(word));
}

/**
 * Raíz de una palabra, para que el singular y el plural cuenten como la misma:
 * "jabones" y "jabon" → "jabon"; "desodorantes" y "desodorante" → "desodorant".
 * @param {string} word  Ya normalizada (minúsculas, sin tildes).
 * @returns {string}
 */
export function rootOf(word) {
  let root = word;
  if (root.length > MIN_WORD_LENGTH && root.endsWith("s")) {
    root = root.slice(0, -1);
  }
  if (root.length > MIN_WORD_LENGTH && root.endsWith("e")) {
    root = root.slice(0, -1);
  }
  return root;
}

/**
 * Raíces de las palabras que describen un producto en un texto.
 * @param {string} text
 * @returns {Set<string>}
 */
export function rootsOf(text) {
  return new Set(describingWords(text).map(rootOf));
}
