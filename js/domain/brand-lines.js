// @ts-check

/**
 * @file Los productos de una misma marca, para pasar de uno a otro.
 * Responsabilidad única: decidir qué «líneas» de la marca de un producto se
 * ofrecen como pestañas en su ficha (Savital: Shampoo · Acondicionador ·
 * Tratamientos), en qué orden y con qué rótulo; y resumir una marca para el
 * encabezado del catálogo cuando se filtra por ella.
 *
 * No hay nada que configurar en el panel: dos productos son de la misma marca
 * si su campo «Marca» dice lo mismo, sin contar mayúsculas ni espacios de más.
 * Funciones puras: se prueban en Node (tests/brand-lines.test.js).
 */

import { shownPrice } from "./line-price.js";

/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("./catalog-repository.js").CatalogRepository} CatalogRepository */

/** Con más productos que estos, la ficha enseña los primeros y un enlace a todos los de la marca. */
export const BRAND_LINES_MAX = 8;

/** Lo que puede separar la marca del resto del nombre: «Savital - Shampoo», «Savital: Shampoo». */
const SEPARATORS = /^[\s\-–—:·,|/]+/;

/**
 * Una pestaña: un producto de la marca y cómo se le llama en ella.
 * @typedef {Object} BrandLine
 * @property {Product} product
 * @property {string} label     «Shampoo», «Acondicionador»… (el nombre sin la marca, si la lleva delante).
 * @property {boolean} current  true en el producto cuya ficha se está viendo.
 */

/**
 * Las pestañas de la ficha de un producto.
 * @typedef {Object} BrandLines
 * @property {string} brand                    La marca, tal como está escrita en el producto.
 * @property {readonly BrandLine[]} lines      Vacía si la marca no tiene más productos a la vista.
 * @property {number} total                    Productos de la marca a la vista en la tienda.
 * @property {readonly string[]} brandNames    Las formas en que la marca está escrita en el catálogo (para filtrar por ella).
 */

/**
 * Lo que identifica a una marca: su nombre sin mayúsculas ni espacios de más.
 * Así «Savital», «savital» y « Savital » son la misma.
 * @param {string} brand
 * @returns {string} "" si no hay marca.
 */
export function brandKey(brand) {
  return brand.trim().replace(/\s+/g, " ").toLocaleLowerCase("es");
}

/**
 * Primera letra en mayúscula, el resto como está escrito.
 * @param {string} text
 * @returns {string}
 */
function capitalize(text) {
  return text.charAt(0).toLocaleUpperCase("es") + text.slice(1);
}

/**
 * Cómo se llama un producto dentro de su marca: su nombre sin la marca delante
 * («Savital Shampoo» → «Shampoo»). Si el nombre es solo la marca, vale el de
 * su categoría («Head & Shoulders», en Shampoo → «Shampoo»); si no la lleva
 * delante, el nombre entero.
 * @param {Product} product
 * @param {string} categoryName  Nombre de su categoría ("" si no se conoce).
 * @returns {string}
 */
export function lineLabel(product, categoryName) {
  const name = product.name.trim().replace(/\s+/g, " ");
  const brand = product.brand.trim().replace(/\s+/g, " ");
  if (brand === "" || brandKey(name.slice(0, brand.length)) !== brandKey(brand)) {
    return name;
  }

  const rest = name.slice(brand.length);
  if (rest === "") {
    return categoryName === "" ? name : categoryName;
  }
  // La marca tiene que ser una palabra entera del nombre: «Sol Protector» sí, «Solar 50» no.
  if (!SEPARATORS.test(rest)) {
    return name;
  }
  const line = rest.replace(SEPARATORS, "");
  if (line === "") {
    return categoryName === "" ? name : categoryName;
  }
  return capitalize(line);
}

/**
 * Posición de cada elemento por su id, para ordenar sin buscar una y otra vez.
 * @param {ReadonlyArray<{ id: string }>} items
 * @returns {Map<string, number>}
 */
function positionsOf(items) {
  /** @type {Map<string, number>} */
  const positions = new Map();
  items.forEach((item, index) => {
    positions.set(item.id, index);
  });
  return positions;
}

/**
 * Los productos de una marca a la vista en la tienda, en el orden en que se
 * ofrecen: primero los del departamento indicado y, dentro de cada grupo, por
 * el orden de las categorías (el que la tienda les dio) y luego el del catálogo.
 * @param {string} key  Clave de la marca (`brandKey`).
 * @param {CatalogRepository} repository
 * @param {string | null} firstDepartment  Departamento que va delante (null: ninguno en especial).
 * @returns {Product[]}
 */
function productsOfBrand(key, repository, firstDepartment) {
  const categoryPosition = positionsOf(repository.categories);
  const productPosition = positionsOf(repository.products);

  /**
   * @param {Product} product
   * @returns {[number, number, number]}
   */
  function rank(product) {
    const sameDepartment = firstDepartment !== null && repository.departmentOf(product.category) === firstDepartment;
    return [
      sameDepartment ? 0 : 1,
      categoryPosition.get(product.category) ?? Number.MAX_SAFE_INTEGER,
      productPosition.get(product.id) ?? Number.MAX_SAFE_INTEGER,
    ];
  }

  return repository.products
    .filter((product) => brandKey(product.brand) === key)
    .map((product) => ({ product, rank: rank(product) }))
    .sort((a, b) => a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1] || a.rank[2] - b.rank[2])
    .map((entry) => entry.product);
}

/**
 * Las formas en que una marca está escrita en el catálogo.
 * @param {string} key
 * @param {CatalogRepository} repository
 * @returns {string[]}
 */
function namesOfBrand(key, repository) {
  return repository.brands.filter((name) => brandKey(name) === key);
}

/**
 * Pone a cada producto su rótulo. Si dos quedan con el mismo («Shampoo» y
 * «Shampoo»), esos dos se nombran enteros para poder distinguirlos.
 * @param {readonly Product[]} products
 * @param {CatalogRepository} repository
 * @param {string} currentId
 * @returns {BrandLine[]}
 */
function labelLines(products, repository, currentId) {
  const lines = products.map((product) => ({
    product,
    label: lineLabel(product, repository.categoriesById.get(product.category)?.name ?? ""),
    current: product.id === currentId,
  }));

  /** @type {Map<string, number>} */
  const timesUsed = new Map();
  for (const line of lines) {
    const key = line.label.toLocaleLowerCase("es");
    timesUsed.set(key, (timesUsed.get(key) ?? 0) + 1);
  }
  for (const line of lines) {
    if ((timesUsed.get(line.label.toLocaleLowerCase("es")) ?? 0) > 1) {
      line.label = line.product.name.trim();
    }
  }
  return lines;
}

/**
 * Las pestañas de marca de la ficha de un producto.
 *
 * Van primero los productos de su mismo departamento (quien mira un shampoo
 * quiere antes el acondicionador que el jabón de la misma marca). Si la marca
 * tiene más de `BRAND_LINES_MAX`, se enseñan los primeros —el que se está
 * viendo siempre entre ellos— y `total` dice cuántos son en realidad.
 *
 * @param {Product} product
 * @param {CatalogRepository} repository
 * @returns {BrandLines}
 */
export function brandLines(product, repository) {
  const key = brandKey(product.brand);
  const brandNames = key === "" ? [] : namesOfBrand(key, repository);
  const siblings = key === "" ? [] : productsOfBrand(key, repository, repository.departmentOf(product.category));

  // Sin marca, o con un solo producto (este): no hay a dónde pasar.
  if (siblings.length < 2 || !siblings.some((other) => other.id === product.id)) {
    return { brand: product.brand.trim(), lines: [], total: siblings.length, brandNames };
  }

  let shown = siblings.slice(0, BRAND_LINES_MAX);
  if (!shown.some((other) => other.id === product.id)) {
    // El que se está viendo no cabía entre los primeros: ocupa el último sitio.
    shown = [...siblings.slice(0, BRAND_LINES_MAX - 1), product];
  }

  return {
    brand: product.brand.trim(),
    lines: labelLines(shown, repository, product.id),
    total: siblings.length,
    brandNames,
  };
}

/**
 * Si los filtros de marca elegidos son una sola marca (aunque esté escrita de
 * dos formas), su clave; si no hay ninguna o hay varias, null.
 * @param {readonly string[]} selected  Marcas marcadas en los filtros.
 * @returns {string | null}
 */
export function singleBrandKey(selected) {
  const keys = new Set(selected.map(brandKey).filter((key) => key !== ""));
  if (keys.size !== 1) {
    return null;
  }
  const [only] = keys;
  return only;
}

/**
 * Resumen de una marca para el encabezado del catálogo.
 * @typedef {Object} BrandSummary
 * @property {string} name                     La marca, como está escrita en el catálogo.
 * @property {number} count                    Productos a la vista.
 * @property {readonly string[]} lineNames     Categorías en las que tiene productos, sin repetir y en orden.
 * @property {number | null} minPrice          Precio más bajo, en céntimos (null si no tiene productos).
 */

/**
 * @param {string} key  Clave de la marca (`brandKey`).
 * @param {CatalogRepository} repository
 * @returns {BrandSummary | null} null si ningún producto a la vista es de esa marca.
 */
export function brandSummary(key, repository) {
  const products = productsOfBrand(key, repository, null);
  if (products.length === 0) {
    return null;
  }

  /** @type {string[]} */
  const lineNames = [];
  for (const product of products) {
    const name = repository.categoriesById.get(product.category)?.name;
    if (name !== undefined && !lineNames.includes(name)) {
      lineNames.push(name);
    }
  }

  return {
    name: namesOfBrand(key, repository)[0] ?? products[0].brand.trim(),
    count: products.length,
    lineNames,
    minPrice: Math.min(...products.map((product) => shownPrice(product).cents)),
  };
}
