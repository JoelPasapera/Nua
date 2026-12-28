// @ts-check

/**
 * @file Repositorio del catálogo en memoria.
 * Responsabilidad única: dar acceso rápido (O(1)) a productos y categorías, y
 * calcular datos derivados estables: árbol de departamentos, marcas, rango de
 * precios y productos relacionados.
 *
 * El árbol tiene dos niveles: departamento → subcategoría. Un producto apunta a
 * la categoría más específica; un departamento sin subcategorías puede tener
 * productos directamente.
 */

import { shownPrice } from "./line-price.js";

/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("../types.js").Category} Category */
/** @typedef {import("../types.js").ProductVariant} ProductVariant */

/**
 * @typedef {Object} CatalogRepository
 * @property {readonly Product[]} products
 * @property {readonly Category[]} categories
 * @property {readonly Category[]} departments          Categorías sin padre, en orden.
 * @property {ReadonlyMap<string, readonly Category[]>} childrenOf  Departamento → subcategorías.
 * @property {ReadonlyMap<string, Product>} byId
 * @property {ReadonlyMap<string, Product>} bySlug
 * @property {ReadonlyMap<string, Category>} categoriesById
 * @property {readonly string[]} brands                Ordenadas alfabéticamente.
 * @property {boolean} hasReviews
 *   true si algún producto tiene reseñas. Sin ninguna, filtrar u ordenar por valoración no tiene sentido y no se ofrece.
 * @property {{ min: number, max: number }} priceBounds Céntimos.
 * @property {(categoryId: string) => string | null} departmentOf
 *   Departamento al que pertenece una categoría (ella misma si ya lo es).
 * @property {(product: Product, categoryId: string) => boolean} matchesCategory
 *   true si el producto está en esa categoría o en una de sus subcategorías.
 * @property {(categoryId: string) => string[]} categoryPath  Nombres: ["Moda", "Mujer"].
 * @property {(product: Product, variantId: string) => ProductVariant} variantOf
 *   Devuelve la variante pedida o, si no existe, la primera.
 * @property {(product: Product, limit: number) => Product[]} related
 * @property {readonly Product[]} popular
 *   Los más pedidos según los pedidos reales, del más al menos pedido (vacío si aún no hay datos).
 */

/**
 * @param {readonly Product[]} products
 * @param {readonly Category[]} categories
 * @param {readonly string[]} [popularIds]  Ids de los más pedidos, en orden (los calcula el panel y van en el catálogo).
 * @returns {CatalogRepository}
 */
export function createCatalogRepository(products, categories, popularIds = []) {
  const byId = new Map(products.map((product) => [product.id, product]));
  const bySlug = new Map(products.map((product) => [product.slug, product]));
  const categoriesById = new Map(categories.map((category) => [category.id, category]));

  const departments = categories.filter((category) => category.parent === undefined);

  /** @type {Map<string, Category[]>} */
  const childrenOf = new Map(departments.map((department) => [department.id, []]));
  for (const category of categories) {
    if (category.parent !== undefined) {
      childrenOf.get(category.parent)?.push(category);
    }
  }

  const brands = [...new Set(products.map((product) => product.brand))].sort((a, b) => a.localeCompare(b, "es"));

  /**
   * @param {string} categoryId
   * @returns {string | null}
   */
  function departmentOf(categoryId) {
    const category = categoriesById.get(categoryId);
    if (category === undefined) {
      return null;
    }
    return category.parent ?? category.id;
  }

  /**
   * @param {Product} product
   * @param {string} categoryId
   * @returns {boolean}
   */
  function matchesCategory(product, categoryId) {
    if (product.category === categoryId) {
      return true;
    }
    return categoriesById.get(product.category)?.parent === categoryId;
  }

  /**
   * @param {string} categoryId
   * @returns {string[]}
   */
  function categoryPath(categoryId) {
    const category = categoriesById.get(categoryId);
    if (category === undefined) {
      return [];
    }
    if (category.parent === undefined) {
      return [category.name];
    }
    const parent = categoriesById.get(category.parent);
    return parent === undefined ? [category.name] : [parent.name, category.name];
  }

  return {
    products,
    categories,
    departments,
    childrenOf,
    byId,
    bySlug,
    categoriesById,
    brands,
    hasReviews: products.some((product) => product.reviews > 0),
    priceBounds: computePriceBounds(products),
    departmentOf,
    matchesCategory,
    categoryPath,
    variantOf,
    related: (product, limit) => findRelated(products, product, limit, departmentOf),
    popular: popularIds
      .map((id) => byId.get(id))
      .filter(/** @returns {product is Product} */ (product) => product !== undefined),
  };
}

/**
 * @param {readonly Product[]} products
 * @returns {{ min: number, max: number }}
 */
function computePriceBounds(products) {
  if (products.length === 0) {
    return { min: 0, max: 0 };
  }

  let min = Number.POSITIVE_INFINITY;
  let max = 0;

  for (const product of products) {
    // El mismo precio con el que se filtra: el más bajo de sus variantes (js/domain/catalog-query.js).
    const price = shownPrice(product).cents;
    min = Math.min(min, price);
    max = Math.max(max, price);
  }

  // Redondeo a soles enteros para que los campos del filtro muestren cifras limpias.
  return { min: Math.floor(min / 100) * 100, max: Math.ceil(max / 100) * 100 };
}

/**
 * @param {Product} product
 * @param {string} variantId
 * @returns {ProductVariant}
 */
function variantOf(product, variantId) {
  const found = product.variants.find((variant) => variant.id === variantId);
  return found ?? product.variants[0];
}

/**
 * Productos parecidos: misma subcategoría primero, luego mismo departamento y
 * etiquetas compartidas; a igualdad, mejor valoración.
 * @param {readonly Product[]} products
 * @param {Product} target
 * @param {number} limit
 * @param {(categoryId: string) => string | null} departmentOf
 * @returns {Product[]}
 */
function findRelated(products, target, limit, departmentOf) {
  const targetTags = new Set(target.tags);
  const targetDepartment = departmentOf(target.category);

  /** @type {Array<{ product: Product, score: number }>} */
  const scored = [];

  for (const product of products) {
    if (product.id === target.id) {
      continue;
    }

    let score = 0;
    if (product.category === target.category) {
      score += 10;
    } else if (departmentOf(product.category) === targetDepartment) {
      score += 4;
    }
    for (const tag of product.tags) {
      if (targetTags.has(tag)) {
        score += 3;
      }
    }

    if (score > 0) {
      scored.push({ product, score: score + product.rating / 10 });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((entry) => entry.product);
}
