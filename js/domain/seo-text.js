// @ts-check

/**
 * @file Textos para buscadores y para el encabezado de la página.
 * Responsabilidad única: redactar títulos, descripciones y la entradilla de la
 * portada, de una categoría y de un producto. Lo usan el servidor (páginas que
 * lee Google) y el navegador (para que el título cambie al navegar), así los
 * dos dicen siempre lo mismo.
 */

export const STORE_NAME = "Núa";

/** Ciudad desde donde se vende: la mayoría de búsquedas locales la incluyen. */
export const STORE_CITY = "Lima";

/** Título de la portada (unos 55 caracteres: Google corta hacia los 60). */
export const HOME_TITLE = `${STORE_NAME} · Aseo personal en ${STORE_CITY}: jabones, shampoo y más`;

/** Descripción de la portada (unos 155 caracteres). */
export const HOME_DESCRIPTION = "Jabones artesanales, shampoo sin sulfatos, desodorantes, cremas, afeitado y toallas en Lima. Arma tu lista y pide por WhatsApp o paga con Yape.";

/** Entradilla de la portada (la misma que trae index.html). */
export const HOME_LEAD = "Jabones artesanales, shampoo sin sulfatos, desodorantes, cremas, afeitado y toallas de algodón. Arma tu lista y envíanosla por WhatsApp.";

/**
 * "S/ 12.90".
 * @param {number} cents
 * @returns {string}
 */
function soles(cents) {
  return `S/ ${(cents / 100).toFixed(2)}`;
}

/**
 * Une una lista en español: "a", "a y b", "a, b y c".
 * @param {readonly string[]} items
 * @returns {string}
 */
export function joinSpanish(items) {
  if (items.length <= 1) {
    return items.join("");
  }
  return `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;
}

/**
 * Resumen de una categoría que se usa en sus textos.
 * @typedef {Object} CategorySummary
 * @property {string} name
 * @property {number} count          Productos de la categoría (y sus subcategorías).
 * @property {readonly string[]} children  Nombres de las subcategorías.
 * @property {number | null} minPrice      Precio más bajo, en céntimos.
 */

/**
 * @param {string} name
 * @returns {string}
 */
export function categoryTitle(name) {
  return `${name} en ${STORE_CITY} | ${STORE_NAME}`;
}

/**
 * Entradilla visible de una categoría (también va como descripción).
 * @param {CategorySummary} summary
 * @returns {string}
 */
export function categoryLead(summary) {
  const products = summary.count === 1 ? "1 producto" : `${summary.count} productos`;
  const parts = [`${summary.name}: ${products}`];
  if (summary.children.length > 0) {
    parts[0] += ` de ${joinSpanish(summary.children.map((child) => child.toLowerCase()))}`;
  }
  parts[0] += ".";
  if (summary.minPrice !== null) {
    parts.push(`Desde ${soles(summary.minPrice)}.`);
  }
  parts.push("Arma tu lista y pide por WhatsApp o paga con Yape.");
  return parts.join(" ");
}

/**
 * @param {string} productName
 * @param {number} priceCents
 * @returns {string}
 */
export function productTitle(productName, priceCents) {
  return `${productName} · ${soles(priceCents)} | ${STORE_NAME}`;
}
