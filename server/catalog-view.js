// @ts-check

/**
 * @file Vista del catálogo para el servidor.
 * Responsabilidad única: leer data/catalogo.json con la misma validación que
 * la tienda y responder preguntas sencillas (categorías, productos de una
 * categoría, tarjeta para compartir) para las páginas que se generan en el
 * servidor: portada, categorías, productos y mapa del sitio.
 *
 * Usa el cargador de la tienda (js/data/catalog-loader.js): un producto que la
 * tienda descartaría (sin foto, con una categoría que no existe, con un dato
 * mal escrito) tampoco tiene página, ni aparece en Google ni en el mapa del
 * sitio. Y un catálogo editado a mano con un error ya no puede tumbar la portada.
 * Funciones puras, sin red: se prueban en Node.
 */

import { parseCatalog } from "../js/data/catalog-loader.js";
import { createCatalogRepository } from "../js/domain/catalog-repository.js";

/** @typedef {import("../js/types.js").Product} Product */
/** @typedef {import("../js/types.js").Category} Category */
/** @typedef {import("../js/domain/catalog-repository.js").CatalogRepository} CatalogRepository */

/** Categoría del catálogo (el mismo tipo que usa la tienda). */
/** @typedef {Category} ServerCategory */

/**
 * @typedef {Object} CatalogView
 * @property {Category[]} categories        En el orden del catálogo.
 * @property {Product[]} products           Válidos y con el precio que vale ahora.
 * @property {Map<string, Category>} byId   Categorías por id.
 * @property {CatalogRepository} repository Las mismas consultas que usa la tienda.
 * @property {Map<string, string>} shareImages  Slug → tarjeta JPEG de 1200×630 que generó el panel.
 */

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
  return typeof value === "object" && value !== null;
}

/**
 * Tarjetas para compartir que siguen valiendo. El cargador de la tienda no las
 * conoce (solo las usa el servidor), así que se leen aparte.
 * Si la oferta con la que se dibujó una tarjeta ya venció, muestra un precio
 * viejo: se deja de usar y se comparte la foto.
 * @param {unknown} raw
 * @param {CatalogRepository} repository
 * @returns {Map<string, string>}
 */
function readShareImages(raw, repository) {
  /** @type {Map<string, string>} */
  const shareImages = new Map();
  if (!isRecord(raw) || !Array.isArray(raw.products)) {
    return shareImages;
  }
  for (const item of raw.products) {
    if (!isRecord(item) || typeof item.slug !== "string" || typeof item.shareImage !== "string" || shareImages.has(item.slug)) {
      continue;
    }
    const product = repository.bySlug.get(item.slug);
    if (product === undefined) {
      continue;
    }
    const hadOffer = typeof item.compareAt === "number" && typeof item.price === "number" && item.compareAt > item.price;
    const offerExpired = hadOffer && product.compareAt === undefined;
    if (!offerExpired) {
      shareImages.set(item.slug, item.shareImage);
    }
  }
  return shareImages;
}

/**
 * Interpreta el catálogo publicado. Si su estructura general no es válida,
 * la vista queda vacía (la tienda mostrará su propio aviso de error).
 * @param {unknown} raw
 * @param {Date} [now]  Para aplicar las ofertas vencidas.
 * @returns {CatalogView}
 */
export function readCatalog(raw, now = new Date()) {
  /** @type {import("../js/data/catalog-loader.js").Catalog} */
  let catalog = { categories: [], products: [], popular: [] };
  try {
    // Los descartes ya los avisa la tienda en la consola del navegador; aquí no se registran en cada visita.
    catalog = parseCatalog(raw, { now, onDiscard: () => {} });
  } catch {
    // Catálogo ausente o sin las listas «categories» y «products».
  }
  const repository = createCatalogRepository(catalog.products, catalog.categories, catalog.popular);
  return {
    categories: catalog.categories,
    products: catalog.products,
    byId: new Map(catalog.categories.map((category) => [category.id, category])),
    repository,
    shareImages: readShareImages(raw, repository),
  };
}

/**
 * Departamentos (categorías sin padre), en orden.
 * @param {CatalogView} view
 * @returns {readonly Category[]}
 */
export function departments(view) {
  return view.repository.departments;
}

/**
 * Subcategorías de un departamento, en orden.
 * @param {CatalogView} view
 * @param {string} departmentId
 * @returns {readonly Category[]}
 */
export function childrenOf(view, departmentId) {
  return view.repository.childrenOf.get(departmentId) ?? [];
}

/**
 * Cadena desde el departamento hasta la categoría (para las migas de pan).
 * @param {CatalogView} view
 * @param {string} categoryId
 * @returns {Category[]}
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
 * @returns {Product[]}
 */
export function productsIn(view, categoryId) {
  return view.products.filter((product) => view.repository.matchesCategory(product, categoryId));
}

/**
 * Categorías que merecen página propia: las que tienen al menos un producto.
 * @param {CatalogView} view
 * @returns {Category[]}
 */
export function indexableCategories(view) {
  return view.categories.filter((category) => productsIn(view, category.id).length > 0);
}
