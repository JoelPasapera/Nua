// @ts-check

/**
 * @file Vista del catálogo para el servidor.
 * Responsabilidad única: leer data/catalogo.json sin confiar en su forma y
 * responder preguntas sencillas (categorías, departamento de cada una,
 * productos de una categoría, precio actual) para las páginas que se
 * generan en el servidor (portada, categorías, productos y mapa del sitio).
 * Funciones puras, sin red: se prueban en Node.
 */

import { withCurrentPrice } from "./product-page.js";

/** @typedef {import("./product-page.js").RawProduct} RawProduct */

/**
 * @typedef {Object} ServerCategory
 * @property {string} id
 * @property {string} name
 * @property {string} [parent]
 */

/**
 * @typedef {Object} CatalogView
 * @property {ServerCategory[]} categories   En el orden del catálogo.
 * @property {RawProduct[]} products         Con el precio que vale ahora.
 * @property {Map<string, ServerCategory>} byId
 */

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
  return typeof value === "object" && value !== null;
}

/**
 * Interpreta el catálogo publicado. Lo que no tiene la forma esperada se ignora.
 * @param {unknown} raw
 * @param {Date} [now]  Para aplicar las ofertas vencidas.
 * @returns {CatalogView}
 */
export function readCatalog(raw, now = new Date()) {
  /** @type {ServerCategory[]} */
  const categories = [];
  /** @type {RawProduct[]} */
  const products = [];

  if (isRecord(raw) && Array.isArray(raw.categories)) {
    for (const item of raw.categories) {
      if (isRecord(item) && typeof item.id === "string" && typeof item.name === "string") {
        /** @type {ServerCategory} */
        const category = { id: item.id, name: item.name };
        if (typeof item.parent === "string") {
          category.parent = item.parent;
        }
        categories.push(category);
      }
    }
  }

  if (isRecord(raw) && Array.isArray(raw.products)) {
    for (const item of raw.products) {
      const valid = isRecord(item)
        && typeof item.slug === "string"
        && typeof item.name === "string"
        && typeof item.price === "number"
        && typeof item.stock === "number";
      if (valid) {
        products.push(withCurrentPrice(/** @type {RawProduct} */ (/** @type {unknown} */ (item)), now));
      }
    }
  }

  return { categories, products, byId: new Map(categories.map((category) => [category.id, category])) };
}

/**
 * Departamentos (categorías sin padre), en orden.
 * @param {CatalogView} view
 * @returns {ServerCategory[]}
 */
export function departments(view) {
  return view.categories.filter((category) => category.parent === undefined);
}

/**
 * Subcategorías de un departamento, en orden.
 * @param {CatalogView} view
 * @param {string} departmentId
 * @returns {ServerCategory[]}
 */
export function childrenOf(view, departmentId) {
  return view.categories.filter((category) => category.parent === departmentId);
}

/**
 * Cadena desde el departamento hasta la categoría (para las migas de pan).
 * @param {CatalogView} view
 * @param {string} categoryId
 * @returns {ServerCategory[]}
 */
export function categoryPath(view, categoryId) {
  const category = view.byId.get(categoryId);
  if (category === undefined) {
    return [];
  }
  const parent = category.parent === undefined ? undefined : view.byId.get(category.parent);
  return parent === undefined ? [category] : [parent, category];
}

/**
 * Productos de una categoría; en un departamento, también los de sus subcategorías.
 * @param {CatalogView} view
 * @param {string} categoryId
 * @returns {RawProduct[]}
 */
export function productsIn(view, categoryId) {
  const ids = new Set([categoryId, ...childrenOf(view, categoryId).map((child) => child.id)]);
  return view.products.filter((product) => ids.has(product.category ?? ""));
}

/**
 * Categorías que merecen página propia: las que tienen al menos un producto.
 * @param {CatalogView} view
 * @returns {ServerCategory[]}
 */
export function indexableCategories(view) {
  return view.categories.filter((category) => productsIn(view, category.id).length > 0);
}
