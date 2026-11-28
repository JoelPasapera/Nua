// @ts-check

/**
 * @file Identificadores legibles para productos y categorías.
 * Responsabilidad única: convertir nombres en slugs de URL únicos y generar ids.
 */

import { normalizeText } from "../lib/text.js";

/** Longitud máxima de un slug: las URL largas se ven mal al compartir. */
const MAX_SLUG_LENGTH = 60;

/**
 * "Jabón de Café 120 g" → "jabon-de-cafe-120-g".
 * @param {string} text
 * @returns {string}
 */
export function slugify(text) {
  const slug = normalizeText(text)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");

  return slug === "" ? "producto" : slug;
}

/**
 * Devuelve `base` o `base-2`, `base-3`… hasta que no choque con `taken`.
 * @param {string} base
 * @param {ReadonlySet<string>} taken
 * @returns {string}
 */
export function uniqueSlug(base, taken) {
  if (!taken.has(base)) {
    return base;
  }
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

/**
 * Siguiente id de producto con el formato p001, p002…
 * @param {readonly string[]} existingIds
 * @returns {string}
 */
export function nextProductId(existingIds) {
  let max = 0;
  for (const id of existingIds) {
    const match = /^p(\d+)$/.exec(id);
    if (match !== null) {
      max = Math.max(max, Number(match[1]));
    }
  }
  return `p${String(max + 1).padStart(3, "0")}`;
}

/**
 * Sufijo corto y aleatorio para nombres de archivo (evita que el navegador
 * muestre una foto vieja guardada en caché con el mismo nombre).
 * @returns {string}
 */
export function randomSuffix() {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(36).padStart(2, "0")).join("").slice(0, 6);
}
