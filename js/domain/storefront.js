// @ts-check

/**
 * @file Lo que muestra la tienda al abrirse, antes de que nadie filtre.
 * Responsabilidad única: calcular, a partir del catálogo, el contenido de las
 * piezas visibles al entrar (barra de departamentos, escaparate, etiquetas y
 * variantes de cada tarjeta, primera página del catálogo), sin dibujar nada.
 *
 * Lo usan las dos mitades de la tienda:
 *   - el navegador, que crea los elementos (js/ui/…), y
 *   - el servidor, que escribe ese mismo HTML en la página (server/store-markup.js).
 * Al salir de una sola función, las dos muestran exactamente lo mismo y la
 * página no «salta» cuando termina de cargar el JavaScript.
 * Funciones puras: se prueban en Node.
 */

import { LOW_STOCK_THRESHOLD } from "../data/commerce-rules.js";
import { formatMoney, pluralize } from "../lib/format.js";
import { isSoldOut } from "./availability.js";
import { DEFAULT_QUERY, runQuery } from "./catalog-query.js";
import { isOnSale, shownDiscount, wholesaleTeaser } from "./line-price.js";
import { pluralVariantName } from "./variant-kinds.js";

/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("../types.js").CatalogResult} CatalogResult */
/** @typedef {import("./catalog-repository.js").CatalogRepository} CatalogRepository */

/** Productos que forman el collage de cada tarjeta del escaparate. */
const COLLAGE_SIZE = 3;

/* ---------------------------- Departamentos ---------------------------- */

/**
 * Departamentos con al menos un producto, en el orden del catálogo.
 * Los vacíos (recién creados, o que se quedaron sin productos) no se ofrecen
 * para navegar: llevarían a una página sin nada.
 * @param {CatalogRepository} repository
 * @returns {import("../types.js").Category[]}
 */
export function visibleDepartments(repository) {
  /** @type {Set<string | null>} */
  const withProducts = new Set(repository.products.map((product) => repository.departmentOf(product.category)));
  return repository.departments.filter((department) => withProducts.has(department.id));
}

/* ---------------------------- Barra de departamentos ---------------------------- */

/**
 * Un botón de la barra.
 * @typedef {{ kind: "all", label: string }
 *   | { kind: "department", label: string, department: string }
 *   | { kind: "offers", label: string }} DepartmentNavItem
 */

/**
 * Botones de la barra, en orden: «Todo», cada departamento con productos y «Ofertas».
 * @param {CatalogRepository} repository
 * @returns {DepartmentNavItem[]}
 */
export function departmentNavItems(repository) {
  return [
    { kind: "all", label: "Todo" },
    ...visibleDepartments(repository).map((department) => /** @type {DepartmentNavItem} */ ({
      kind: "department",
      label: department.name,
      department: department.id,
    })),
    { kind: "offers", label: "Ofertas" },
  ];
}

/* ---------------------------- Escaparate ---------------------------- */

/**
 * Una tarjeta del escaparate «Compra por categoría».
 * @typedef {Object} ShowcaseTile
 * @property {string} id            Id del departamento.
 * @property {string} name
 * @property {string} countLabel    "6 productos".
 * @property {string} detail        Sus subcategorías, "Jabón en barra, Gel de ducha"; "" si no tiene.
 * @property {string[]} thumbnails  Fotos pequeñas de sus productos más populares con stock (hasta 3).
 */

/**
 * Tarjetas del escaparate: una por departamento con productos.
 * @param {CatalogRepository} repository
 * @returns {ShowcaseTile[]}
 */
export function showcaseTiles(repository) {
  /** @type {ShowcaseTile[]} */
  const tiles = [];

  for (const department of visibleDepartments(repository)) {
    const members = repository.products.filter((product) => repository.matchesCategory(product, department.id));
    const featured = members
      .filter((product) => !isSoldOut(product))
      .sort((a, b) => b.rating * Math.log10(b.reviews + 10) - a.rating * Math.log10(a.reviews + 10))
      .slice(0, COLLAGE_SIZE);

    tiles.push({
      id: department.id,
      name: department.name,
      countLabel: pluralize(members.length, "producto", "productos"),
      // Las subcategorías orientan; sin ellas basta el conteo.
      detail: (repository.childrenOf.get(department.id) ?? []).map((child) => child.name).join(", "),
      thumbnails: featured.map((product) => product.thumbnail),
    });
  }

  return tiles;
}

/* ---------------------------- Lo más pedido ---------------------------- */

/** Productos que caben en la fila. */
const POPULAR_SHOWN = 8;

/** Con menos de estos no hay fila: dos productos sueltos no son «lo más pedido». */
const POPULAR_MIN_SHOWN = 3;

/**
 * Productos de la fila «Lo más pedido»: los que más se llevan según los
 * pedidos reales (los calcula el panel), sin los agotados.
 * @param {CatalogRepository} repository
 * @returns {Product[]} Vacío si aún no hay datos suficientes: entonces la fila no se muestra.
 */
export function popularRow(repository) {
  const inStock = repository.popular.filter((product) => !isSoldOut(product)).slice(0, POPULAR_SHOWN);
  return inStock.length >= POPULAR_MIN_SHOWN ? inStock : [];
}

/* ---------------------------- Qué fotos se piden primero ---------------------------- */

/**
 * Cuándo pide el navegador una foto.
 * - "lazy":  al acercarse a la pantalla (lo normal).
 * - "eager": sin esperar, porque está en lo primero que se ve.
 * - "first": sin esperar y por delante de las demás: es la foto principal de la página.
 * @typedef {"lazy" | "eager" | "first"} PhotoLoading
 */

/** Tarjetas del escaparate que caben en la primera pantalla de un teléfono (dos filas de dos). */
const EAGER_SHOWCASE_TILES = 4;

/** Tarjetas de producto que abren la página cuando no hay escaparate (la primera fila en escritorio). */
const EAGER_CARDS = 4;

/** Productos de «Lo más pedido» que se ven sin desplazar la fila en un teléfono. */
const EAGER_POPULAR = 3;

/**
 * Cuándo pide sus fotos una tarjeta del escaparate.
 * @param {number} index             Posición de la tarjeta.
 * @param {boolean} showcaseVisible  false si la página abre filtrada: el escaparate está oculto y no debe descargar nada.
 * @returns {PhotoLoading}
 */
export function showcasePhotoLoading(index, showcaseVisible) {
  return showcaseVisible && index < EAGER_SHOWCASE_TILES ? "eager" : "lazy";
}

/**
 * Cuándo pide su foto un producto de la fila «Lo más pedido», que va encima
 * del escaparate y se oculta con él.
 * @param {number} index             Posición en la fila.
 * @param {boolean} showcaseVisible
 * @returns {PhotoLoading}
 */
export function popularPhotoLoading(index, showcaseVisible) {
  return showcaseVisible && index < EAGER_POPULAR ? "eager" : "lazy";
}

/**
 * Cuándo pide su foto una tarjeta de producto.
 * Con el escaparate a la vista, las tarjetas quedan más abajo y ninguna se
 * adelanta. Sin él, las primeras son lo primero que se ve.
 * @param {number} index             Posición de la tarjeta en la página.
 * @param {boolean} showcaseVisible
 * @returns {PhotoLoading}
 */
export function cardPhotoLoading(index, showcaseVisible) {
  return !showcaseVisible && index < EAGER_CARDS ? "first" : "lazy";
}

/* ---------------------------- Tarjeta de producto ---------------------------- */

/**
 * Etiqueta de estado de una tarjeta.
 * @typedef {Object} CardBadge
 * @property {"sale" | "muted" | "warning"} tone
 * @property {string} text
 */

/**
 * Etiquetas de un producto: rebaja, agotado o últimas unidades.
 * @param {Product} product
 * @returns {CardBadge[]}
 */
export function cardBadges(product) {
  /** @type {CardBadge[]} */
  const badges = [];

  if (isOnSale(product)) {
    // La cifra acompaña al precio anunciado: si ese precio no es el rebajado (el más bajo es el
    // precio propio de una variante), se dice «Rebaja» sin cifra. Tampoco se anuncia nunca «−0 %».
    const percent = shownDiscount(product);
    badges.push({ tone: "sale", text: percent > 0 ? `Rebaja −${percent} %` : "Rebaja" });
  }

  if (isSoldOut(product)) {
    badges.push({ tone: "muted", text: "Agotado" });
  } else if (product.stock <= LOW_STOCK_THRESHOLD) {
    badges.push({ tone: "warning", text: product.stock === 1 ? "Queda 1" : `Quedan ${product.stock}` });
  }

  return badges;
}

/** Con más variantes que estas, la tarjeta dice cuántas son en lugar de nombrarlas todas. */
const NAMED_VARIANTS_MAX = 4;

/**
 * Resumen de las opciones de un producto en su tarjeta.
 * @typedef {{ kind: "text", text: string }
 *   | { kind: "dots", label: string, dots: { title: string, color: string }[] }} VariantSummary
 *   text: "Aroma: Lavanda, Coco" o, si son muchas, "14 tipos"; dots: un punto de color por variante.
 */

/**
 * @param {Product} product
 * @returns {VariantSummary | null} null si el producto no tiene opciones que elegir.
 */
export function variantSummary(product) {
  if (product.variants.length < 2) {
    return null;
  }
  const labels = product.variants.map((variant) => variant.label);
  const allHaveColor = product.variants.every((variant) => variant.color !== undefined);

  if (!allHaveColor) {
    // Catorce nombres seguidos no caben en una tarjeta ni se leen: basta con decir cuántos hay.
    if (labels.length > NAMED_VARIANTS_MAX) {
      return { kind: "text", text: `${labels.length} ${pluralVariantName(product.variantName)}` };
    }
    return { kind: "text", text: `${product.variantName}: ${labels.join(", ")}` };
  }
  return {
    kind: "dots",
    label: `${labels.length} colores: ${labels.join(", ")}`,
    dots: product.variants.map((variant) => ({ title: variant.label, color: variant.color ?? "transparent" })),
  };
}

/**
 * Lo que la tarjeta dice del precio por mayor de un producto: su primer
 * escalón, que es el que antes se alcanza («6 o más: S/ 16.00 c/u»). Los
 * demás se ven en la ficha.
 * @param {Product} product
 * @returns {string | null} null si no tiene precio por mayor que anunciar (o está agotado).
 */
export function cardWholesaleNote(product) {
  if (isSoldOut(product)) {
    return null;
  }
  return wholesaleTeaser(product, formatMoney);
}

/**
 * Lo que hace el botón de la tarjeta.
 * - `add`: añade el producto a la lista sin más (no hay nada que elegir).
 * - `choose`: abre la ficha, porque antes hay que elegir tipo, aroma, talla…
 *   Añadir sin preguntar metería siempre la primera variante.
 * @typedef {{ action: "add" | "choose", label: string, disabled: boolean }} CardButton
 */

/**
 * Botón de la tarjeta de un producto. Lo usan el navegador y el servidor, para
 * que la tarjeta salga igual en los dos.
 * @param {Product} product
 * @returns {CardButton}
 */
export function cardButton(product) {
  if (isSoldOut(product)) {
    return { action: "add", label: "Agotado", disabled: true };
  }
  if (product.variants.length > 1) {
    return { action: "choose", label: "Elegir", disabled: false };
  }
  return { action: "add", label: "Añadir", disabled: false };
}

/* ---------------------------- Primera página del catálogo ---------------------------- */

/** Buscador que nunca filtra: la primera página no depende de ningún texto. */
const NO_SEARCH = Object.freeze({ search: () => null });

/** @type {ReadonlySet<string>} */
const NO_FAVORITES = new Set();

/**
 * La primera página del catálogo tal como la abre la tienda: todo el catálogo
 * (o una categoría) en el orden por defecto, sin búsqueda ni otros filtros.
 * @param {CatalogRepository} repository
 * @param {string} [categoryId]  "" para la portada.
 * @returns {CatalogResult}
 */
export function firstPage(repository, categoryId = "") {
  return runQuery({ ...DEFAULT_QUERY, category: categoryId }, { repository, searchIndex: NO_SEARCH, favorites: NO_FAVORITES });
}
