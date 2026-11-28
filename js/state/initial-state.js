// @ts-check

/**
 * @file Estado inicial de la aplicación.
 * Responsabilidad única: reconstruir el estado a partir de lo guardado en el
 * navegador, validando cada dato para no arrancar nunca con algo corrupto.
 */

import { readStored } from "../core/storage.js";
import { DEFAULT_QUERY } from "../domain/catalog-query.js";
import { MAX_QTY_PER_LINE, RECENT_LIMIT } from "../data/commerce-rules.js";

/** @typedef {import("../types.js").AppState} AppState */
/** @typedef {import("../types.js").CartLine} CartLine */
/** @typedef {import("../types.js").CatalogView} CatalogView */
/** @typedef {import("../types.js").Theme} Theme */
/** @typedef {import("../domain/catalog-repository.js").CatalogRepository} CatalogRepository */

/** Claves de almacenamiento, compartidas con js/state/persistence.js. */
export const STORAGE_KEYS = Object.freeze({
  cart: "cart",
  coupon: "coupon",
  favorites: "favorites",
  recent: "recent",
  view: "view",
  theme: "theme",
  orders: "orders",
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

/**
 * @param {unknown} value
 * @returns {value is string | null}
 */
function isNullableString(value) {
  return value === null || typeof value === "string";
}

/* ---------------------------- Saneado contra el catálogo ---------------------------- */

/**
 * Quita líneas de productos que ya no existen y ajusta cantidades al stock actual.
 * @param {CartLine[]} lines
 * @param {CatalogRepository} repository
 * @returns {CartLine[]}
 */
function sanitizeCart(lines, repository) {
  /** @type {CartLine[]} */
  const clean = [];

  for (const line of lines) {
    const product = repository.byId.get(line.productId);
    if (product === undefined || product.stock <= 0) {
      continue;
    }
    const variant = repository.variantOf(product, line.variantId);
    const qty = Math.min(line.qty, product.stock, MAX_QTY_PER_LINE);
    clean.push({ productId: product.id, variantId: variant.id, qty });
  }

  return clean;
}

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
 * @returns {AppState}
 */
export function createInitialState(repository) {
  const cart = readStored(STORAGE_KEYS.cart, /** @type {CartLine[]} */ ([]), isCartLines);
  const favorites = readStored(STORAGE_KEYS.favorites, /** @type {string[]} */ ([]), isStringArray);
  const recent = readStored(STORAGE_KEYS.recent, /** @type {string[]} */ ([]), isStringArray);

  return {
    query: { ...DEFAULT_QUERY },
    cart: sanitizeCart(cart, repository),
    coupon: readStored(STORAGE_KEYS.coupon, /** @type {string | null} */ (null), isNullableString),
    favorites: keepKnownIds(favorites, repository),
    recent: keepKnownIds(recent, repository).slice(0, RECENT_LIMIT),
    view: readStored(STORAGE_KEYS.view, /** @type {CatalogView} */ ("grid"), isView),
    theme: readBootTheme(),
    route: { name: "catalog", params: new URLSearchParams() },
  };
}
