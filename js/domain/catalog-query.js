// @ts-check

/**
 * @file Ejecución de consultas sobre el catálogo.
 * Responsabilidad única: filtrar, contar facetas, ordenar y paginar.
 * Son funciones puras: misma entrada, misma salida, sin tocar el DOM ni el estado.
 */

import { PAGE_SIZE } from "../data/commerce-rules.js";
import { isSoldOut } from "./availability.js";
import { isOnSale, shownPrice } from "./line-price.js";

/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("../types.js").CatalogQuery} CatalogQuery */
/** @typedef {import("../types.js").CatalogResult} CatalogResult */
/** @typedef {import("../types.js").SortKey} SortKey */
/** @typedef {import("./catalog-repository.js").CatalogRepository} CatalogRepository */
/** @typedef {import("./search-index.js").SearchIndex} SearchIndex */

/** @type {Readonly<CatalogQuery>} */
export const DEFAULT_QUERY = Object.freeze({
  text: "",
  category: "",
  brands: [],
  priceMin: null,
  priceMax: null,
  minRating: 0,
  inStock: false,
  onSale: false,
  favoritesOnly: false,
  sort: "relevance",
  page: 1,
});

/** Puntos que suma una rebaja en la relevancia (la popularidad ronda 8–13). */
const SALE_BONUS = 1.5;

/** Penalización que manda lo agotado al final en la relevancia. */
const SOLD_OUT_PENALTY = 1000;

/**
 * Lo que suma un producto destacado cuando no se busca nada: más que cualquier
 * popularidad, para que vaya delante; menos que la penalización de lo agotado,
 * para que un destacado sin unidades no encabece la lista.
 */
const FEATURED_BONUS = 100;

/** @type {ReadonlySet<string>} */
export const SORT_KEYS = new Set(["relevance", "price-asc", "price-desc", "rating", "newest", "name"]);

/**
 * @param {string} value
 * @returns {value is SortKey}
 */
export function isSortKey(value) {
  return SORT_KEYS.has(value);
}

/**
 * Dependencias que necesita la consulta además de la propia query.
 * @typedef {Object} QueryContext
 * @property {CatalogRepository} repository
 * @property {Pick<SearchIndex, "search">} searchIndex
 *   Solo se usa su método search(); el servidor, que nunca busca, pasa uno que devuelve null.
 * @property {ReadonlySet<string>} favorites
 */

/**
 * Qué filtros se aplican en una pasada. Permite reutilizar el mismo filtro para
 * contar facetas "ignorando" la propia faceta (así una categoría muestra cuántos
 * resultados daría si la eligieras, aunque ahora estés en otra).
 * @typedef {Object} FilterSkips
 * @property {boolean} [category]
 * @property {boolean} [brands]
 */

/**
 * @param {Product} product
 * @param {CatalogQuery} query
 * @param {QueryContext} context
 * @param {FilterSkips} skip
 * @returns {boolean}
 */
function passesFilters(product, query, context, skip) {
  const { favorites, repository } = context;

  if (skip.category !== true && query.category !== "" && !repository.matchesCategory(product, query.category)) {
    return false;
  }
  if (skip.brands !== true && query.brands.length > 0 && !query.brands.includes(product.brand)) {
    return false;
  }
  // El precio de un producto, para filtrar y ordenar, es el más bajo al que se puede comprar.
  const price = shownPrice(product).cents;
  if (query.priceMin !== null && price < query.priceMin) {
    return false;
  }
  if (query.priceMax !== null && price > query.priceMax) {
    return false;
  }
  if (product.rating < query.minRating) {
    return false;
  }
  if (query.inStock && isSoldOut(product)) {
    return false;
  }
  if (query.onSale && !isOnSale(product)) {
    return false;
  }
  if (query.favoritesOnly && !favorites.has(product.id)) {
    return false;
  }
  return true;
}

/**
 * Comparador para cada clave de orden. "relevance" usa la puntuación de búsqueda
 * y, sin texto, la popularidad (valoración ponderada por número de reseñas).
 * @param {SortKey} sort
 * @param {Map<string, number> | null} scores
 * @returns {(a: Product, b: Product) => number}
 */
function comparatorFor(sort, scores) {
  switch (sort) {
    case "price-asc":
      return (a, b) => shownPrice(a).cents - shownPrice(b).cents;
    case "price-desc":
      return (a, b) => shownPrice(b).cents - shownPrice(a).cents;
    case "rating":
      return (a, b) => b.rating - a.rating || b.reviews - a.reviews;
    case "newest":
      return (a, b) => b.createdAt.localeCompare(a.createdAt);
    case "name":
      return (a, b) => a.name.localeCompare(b.name, "es");
    case "relevance":
    default:
      return (a, b) => relevanceOf(b, scores) - relevanceOf(a, scores);
  }
}

/**
 * @param {Product} product
 * @param {Map<string, number> | null} scores
 * @returns {number}
 */
function relevanceOf(product, scores) {
  const popularity = product.rating * Math.log10(product.reviews + 10);
  // Lo agotado nunca encabeza; las rebajas suben un poco.
  const stockPenalty = isSoldOut(product) ? SOLD_OUT_PENALTY : 0;
  const saleBonus = isOnSale(product) ? SALE_BONUS : 0;

  if (scores === null) {
    const featuredBonus = product.featured === true ? FEATURED_BONUS : 0;
    return popularity + saleBonus + featuredBonus - stockPenalty;
  }
  // La búsqueda manda; la popularidad solo desempata (y lo destacado no adelanta a lo que se busca).
  return (scores.get(product.id) ?? 0) * 100 + popularity + saleBonus - stockPenalty;
}

/**
 * ¿Va este producto en cabeza de la lista por estar destacado? Solo si se puede pedir.
 * @param {Product} product
 * @returns {boolean}
 */
function leadsTheList(product) {
  return product.featured === true && !isSoldOut(product);
}

/**
 * Reparte los productos ya ordenados en turnos por departamento: el mejor de cada
 * uno, luego el segundo de cada uno, y así. Mantiene el orden dentro de cada
 * departamento. O(n).
 * Lo agotado va siempre al final, aunque su departamento tenga turno.
 * @param {readonly Product[]} sorted
 * @param {(categoryId: string) => string | null} departmentOf
 * @param {readonly string[]} departmentOrder  Orden de los turnos.
 * @returns {Product[]}
 */
function interleaveByDepartment(sorted, departmentOf, departmentOrder) {
  /** @type {Map<string, Product[]>} */
  const queues = new Map(departmentOrder.map((id) => [id, []]));
  /** @type {Product[]} */
  const soldOut = [];

  for (const product of sorted) {
    if (isSoldOut(product)) {
      soldOut.push(product);
      continue;
    }
    const department = departmentOf(product.category) ?? product.category;
    let queue = queues.get(department);
    if (queue === undefined) {
      queue = [];
      queues.set(department, queue);
    }
    queue.push(product);
  }

  /** @type {Product[]} */
  const result = [];
  const cursors = [...queues.values()].map((queue) => ({ queue, next: 0 }));

  const available = sorted.length - soldOut.length;

  while (result.length < available) {
    for (const cursor of cursors) {
      if (cursor.next < cursor.queue.length) {
        result.push(cursor.queue[cursor.next]);
        cursor.next += 1;
      }
    }
  }

  return [...result, ...soldOut];
}

/**
 * @param {Map<string, number>} counts
 * @param {string} key
 * @returns {void}
 */
function increment(counts, key) {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}

/**
 * Ejecuta la consulta completa.
 * @param {CatalogQuery} query
 * @param {QueryContext} context
 * @returns {CatalogResult}
 */
export function runQuery(query, context) {
  const { repository, searchIndex } = context;
  const scores = searchIndex.search(query.text);

  // 1. Candidatos por texto (todos si no hay texto).
  const candidates = scores === null
    ? repository.products
    : repository.products.filter((product) => scores.has(product.id));

  /** @type {Product[]} */
  const matches = [];
  /** @type {Map<string, number>} */
  const categoryCounts = new Map();
  /** @type {Map<string, number>} */
  const brandCounts = new Map();

  // 2. Una sola pasada: filtra y cuenta facetas a la vez.
  for (const product of candidates) {
    if (passesFilters(product, query, context, { category: true })) {
      // Cuenta en su subcategoría y también en su departamento.
      increment(categoryCounts, product.category);
      const department = repository.departmentOf(product.category);
      if (department !== null && department !== product.category) {
        increment(categoryCounts, department);
      }
    }
    if (passesFilters(product, query, context, { brands: true })) {
      increment(brandCounts, product.brand);
    }
    if (passesFilters(product, query, context, {})) {
      matches.push(product);
    }
  }

  // 3. Orden. Sin búsqueda ni categoría, "relevancia" funciona como escaparate:
  // alterna departamentos para que la primera página muestre de todo.
  matches.sort(comparatorFor(query.sort, scores));
  const isStorefront = query.sort === "relevance" && scores === null && query.category === "";
  // En el escaparate, los destacados van primero y fuera del reparto por departamentos:
  // el dueño los eligió para abrir la tienda, vengan del departamento que vengan.
  const ordered = isStorefront
    ? [
      ...matches.filter(leadsTheList),
      ...interleaveByDepartment(
        matches.filter((product) => !leadsTheList(product)),
        repository.departmentOf,
        repository.departments.map((department) => department.id),
      ),
    ]
    : matches;

  // 4. Paginación, con la página ajustada al rango válido.
  const pageCount = Math.max(1, Math.ceil(ordered.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, query.page), pageCount);
  const start = (page - 1) * PAGE_SIZE;

  return {
    items: ordered.slice(start, start + PAGE_SIZE),
    total: ordered.length,
    page,
    pageCount,
    categoryCounts,
    brandCounts,
  };
}

/**
 * Número de filtros activos (sin contar texto, orden ni página), para el botón móvil.
 * @param {CatalogQuery} query
 * @returns {number}
 */
export function countActiveFilters(query) {
  let count = 0;
  if (query.category !== "") count += 1;
  count += query.brands.length;
  if (query.priceMin !== null) count += 1;
  if (query.priceMax !== null) count += 1;
  if (query.minRating > 0) count += 1;
  if (query.inStock) count += 1;
  if (query.onSale) count += 1;
  if (query.favoritesOnly) count += 1;
  return count;
}

/**
 * ¿Se está viendo la tienda tal como abre, sin buscar ni filtrar?
 * Solo entonces se muestra el escaparate «Compra por categoría».
 * @param {CatalogQuery} query
 * @returns {boolean}
 */
export function isUnfiltered(query) {
  return query.text.trim() === "" && countActiveFilters(query) === 0;
}
