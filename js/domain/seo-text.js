// @ts-check

/**
 * @file Textos para buscadores y para el encabezado de la página.
 * Responsabilidad única: redactar títulos, descripciones y la entradilla de la
 * portada, de una categoría y de un producto. Lo usan el servidor (páginas que
 * lee Google) y el navegador (para que el título cambie al navegar), así los
 * dos dicen siempre lo mismo.
 */

import { DEFAULT_SETTINGS } from "../data/store-settings.js";
import { soles } from "../lib/format.js";
import { shownPriceText } from "./line-price.js";

/** @typedef {import("../data/store-settings.js").HomeSettings} HomeSettings */

export const STORE_NAME = "Núa";

/** Ciudad desde donde se vende: la mayoría de búsquedas locales la incluyen. */
export const STORE_CITY = "Lima";

/** Título de fábrica de la portada (unos 55 caracteres: Google corta hacia los 60). */
export const HOME_TITLE = `${STORE_NAME} · Aseo personal en ${STORE_CITY}: jabones, shampoo y más`;

/** Descripción de fábrica de la portada (unos 155 caracteres); acompaña a la presentación de fábrica. */
export const HOME_DESCRIPTION = "Jabones artesanales, shampoo sin sulfatos, desodorantes, cremas, afeitado y toallas en Lima. Arma tu lista y pide por WhatsApp o paga con Yape.";

/** Presentación de fábrica de la portada (la misma que trae index.html). */
export const HOME_LEAD = DEFAULT_SETTINGS.home.lead;

/** Largo máximo de una descripción para buscadores: Google corta hacia los 160 caracteres. */
const DESCRIPTION_MAX = 160;

/**
 * Recorta un texto a un largo máximo sin partir una palabra, con puntos
 * suspensivos si hubo que cortar.
 * @param {string} text
 * @param {number} max
 * @returns {string}
 */
export function clipText(text, max) {
  if (text.length <= max) {
    return text;
  }
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  const whole = lastSpace > max / 2 ? cut.slice(0, lastSpace) : cut;
  return `${whole.replace(/[\s,;:.]+$/, "")}…`;
}

/**
 * Título de la portada: el que escribió la tienda o, si no escribió ninguno, el de fábrica.
 * @param {HomeSettings} home
 * @returns {string}
 */
export function homeTitle(home) {
  return home.seoTitle === "" ? HOME_TITLE : home.seoTitle;
}

/**
 * Descripción de la portada para Google y para las vistas previas al compartir.
 * Es la presentación que escribió la tienda, recortada a lo que Google muestra.
 * Con la presentación de fábrica vale la descripción de fábrica, que dice lo
 * mismo pensada para ese largo.
 * @param {HomeSettings} home
 * @returns {string}
 */
export function homeDescription(home) {
  if (home.lead === HOME_LEAD) {
    return HOME_DESCRIPTION;
  }
  return clipText(home.lead, DESCRIPTION_MAX);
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
 * Título de la página de un producto: "Gel de ducha 500 ml · S/ 21.90 | Núa".
 * Si sus variantes cuestan distinto: "… · desde S/ 10.00 | Núa".
 * @param {import("../types.js").Product} product
 * @returns {string}
 */
export function productTitle(product) {
  return `${product.name} · ${shownPriceText(product, soles, "desde")} | ${STORE_NAME}`;
}
