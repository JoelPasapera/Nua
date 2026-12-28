// @ts-check

/**
 * @file Estado inicial de la aplicación.
 * Responsabilidad única: reconstruir el estado a partir de lo guardado en el
 * navegador, validando cada dato para no arrancar nunca con algo corrupto.
 */

import { readStored } from "../core/storage.js";
import { DEFAULT_QUERY } from "../domain/catalog-query.js";
import { RECENT_LIMIT } from "../data/commerce-rules.js";
import { normalizeCart } from "../domain/cart.js";
import { parsePastOrders } from "../domain/past-orders.js";

/** @typedef {import("../types.js").AppState} AppState */
/** @typedef {import("../types.js").CartLine} CartLine */
/** @typedef {import("../types.js").CatalogView} CatalogView */
/** @typedef {import("../types.js").Theme} Theme */
/** @typedef {import("../domain/catalog-repository.js").CatalogRepository} CatalogRepository */

/** Claves de almacenamiento, compartidas con js/state/persistence.js. */
export const STORAGE_KEYS = Object.freeze({
  cart: "cart",
  favorites: "favorites",
  recent: "recent",
  pastOrders: "past-orders",
  view: "view",
  theme: "theme",
});

/* ---------------------------- Guardias de tipo ---------------------------- */

/**
 * @param {unknown} value
 * @returns {value is string[]}
 */
function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

/**
 * @param {unknown} value
 * @returns {value is CartLine[]}
 */
function isCartLines(value) {
  if (!Array.isArray(value)) {
    return false;
  }
  return value.every((line) => {
    if (typeof line !== "object" || line === null) {
      return false;
    }
    const candidate = /** @type {Record<string, unknown>} */ (line);
    return (
      typeof candidate.productId === "string" &&
      typeof candidate.variantId === "string" &&
      Number.isInteger(candidate.qty) &&
      /** @type {number} */ (candidate.qty) > 0
    );
  });
}

/**
 * @param {unknown} value
 * @returns {value is CatalogView}
 */
function isView(value) {
  return value === "grid" || value === "list";
}

/**
 * @param {unknown} value
 * @returns {value is Theme}
 */
function isTheme(value) {
  return value === "light" || value === "dark";
}

/* ---------------------------- Saneado contra el catálogo ---------------------------- */

/**
 * @param {string[]} ids
 * @param {CatalogRepository} repository
 * @returns {string[]}
 */
function keepKnownIds(ids, repository) {
  return ids.filter((id) => repository.byId.has(id));
}

/**
 * Tema inicial: el que fijó js/theme-boot.js en <html> antes de pintar.
 * @returns {Theme}
 */
function readBootTheme() {
  const fromDocument = document.documentElement.dataset.theme;
  if (isTheme(fromDocument)) {
    return fromDocument;
  }
  return readStored(STORAGE_KEYS.theme, "light", isTheme);
}

/**
 * @param {CatalogRepository} repository
 * @param {number} maxPerLine  Máximo de unidades por línea que fija la tienda.
 * @returns {AppState}
 */
export function createInitialState(repository, maxPerLine) {
  const cart = readStored(STORAGE_KEYS.cart, /** @type {CartLine[]} */ ([]), isCartLines);
  const favorites = readStored(STORAGE_KEYS.favorites, /** @type {string[]} */ ([]), isStringArray);
  const recent = readStored(STORAGE_KEYS.recent, /** @type {string[]} */ ([]), isStringArray);

  return {
    query: { ...DEFAULT_QUERY },
    // La lista guardada puede ser de antes de un cambio de catálogo: se ajusta a lo que hay ahora.
    cart: normalizeCart(cart, repository, maxPerLine),
    favorites: keepKnownIds(favorites, repository),
    recent: keepKnownIds(recent, repository).slice(0, RECENT_LIMIT),
    // Tal como se enviaron: qué se puede repetir hoy se decide al ofrecerlo (js/domain/reorder.js).
    pastOrders: parsePastOrders(readStored(STORAGE_KEYS.pastOrders, /** @type {unknown} */ ([]))),
    view: readStored(STORAGE_KEYS.view, /** @type {CatalogView} */ ("grid"), isView),
    theme: readBootTheme(),
    route: { name: "catalog", params: new URLSearchParams() },
  };
}
