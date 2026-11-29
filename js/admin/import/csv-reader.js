// @ts-check

/**
 * @file Lector de CSV.
 * Responsabilidad única: convertir un texto CSV en una tabla de textos.
 *
 * Acepta comillas con saltos de línea dentro y "" como comilla escapada
 * (RFC 4180), y adivina el separador: en Perú, Excel guarda los CSV con «;»
 * porque la coma puede ser el separador decimal.
 */

const CANDIDATES = [";", ",", "\t"];

/**
 * Cuenta un separador en la primera línea, fuera de comillas.
 * @param {string} line
 * @param {string} separator
 * @returns {number}
 */
function countOutsideQuotes(line, separator) {
  let count = 0;
  let quoted = false;
  for (const char of line) {
    if (char === '"') {
      quoted = !quoted;
    } else if (char === separator && !quoted) {
      count += 1;
    }
  }
  return count;
}

/**
 * @param {string} text
 * @returns {string}
 */
export function detectSeparator(text) {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  let best = ",";
  let bestCount = 0;
  for (const separator of CANDIDATES) {
    const count = countOutsideQuotes(firstLine, separator);
    if (count > bestCount) {
      best = separator;
      bestCount = count;
    }
  }
  return best;
}

/**
 * @param {string} input
 * @returns {string[][]}
 */
export function parseCsv(input) {
  const text = input.replace(/^﻿/, "");
  const separator = detectSeparator(text);
  /** @type {string[][]} */
  const rows = [];
  /** @type {string[]} */
  let row = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === separator) {
      row.push(field.trim());
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") {
        i += 1;
      }
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }
  return rows;
}
