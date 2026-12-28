// @ts-check

/**
 * @file Carga del catálogo desde data/catalogo.json.
 * Responsabilidad única: descargar el catálogo, validar su forma y normalizarlo
 * para el resto de la aplicación.
 *
 * Los productos viven en un JSON (y no en código) para que se puedan editar sin
 * tocar JavaScript, y para que cambiar a una API real sea cambiar una URL.
 * Si un producto llega mal formado se descarta y se avisa por consola, en lugar
 * de romper toda la tienda.
 *
 * El servidor usa la misma validación para sus páginas (server/catalog-view.js):
 * así nunca publica en Google ni en el mapa del sitio un producto que la tienda
 * descartaría al cargar.
 */

import { readOwnPrice, readWholesale } from "../domain/line-price.js";
import { effectivePrice, isValidDate } from "../domain/sale-window.js";
import { SINGLE_VARIANT_ID } from "./commerce-rules.js";

/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("../types.js").Category} Category */
/** @typedef {import("../types.js").ProductVariant} ProductVariant */

/**
 * @typedef {Object} Catalog
 * @property {Category[]} categories
 * @property {Product[]} products
 * @property {string[]} popular  Ids de los productos más pedidos, del más al menos pedido (lo calcula el panel).
 */

/** Tope de productos en «popular»: lo que el panel publica como mucho (js/admin/stats/popular-products.js). */
const POPULAR_MAX = 12;

/** Variante implícita de los productos sin opciones. */
const SINGLE_VARIANT = Object.freeze({ id: SINGLE_VARIANT_ID, label: "Única" });

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/* ---------------------------- Lectores tolerantes ---------------------------- */

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * @param {Record<string, unknown>} record
 * @param {string} key
 * @returns {string}
 */
function requireString(record, key) {
  const value = record[key];
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`"${key}" debe ser un texto no vacío`);
  }
  return value;
}

/**
 * Texto que puede venir vacío (por ejemplo, un producto aún sin descripción).
 * @param {Record<string, unknown>} record
 * @param {string} key
 * @returns {string}
 */
function optionalString(record, key) {
  const value = record[key];
  if (value === undefined || value === null) {
    return "";
  }
  if (typeof value !== "string") {
    throw new Error(`"${key}" debe ser un texto`);
  }
  return value;
}

/**
 * @param {Record<string, unknown>} record
 * @param {string} key
 * @param {number} min
 * @returns {number}
 */
function requireNumber(record, key, min) {
  const value = record[key];
  if (typeof value !== "number" || !Number.isFinite(value) || value < min) {
    throw new Error(`"${key}" debe ser un número mayor o igual que ${min}`);
  }
  return value;
}

/**
 * @param {Record<string, unknown>} record
 * @param {string} key
 * @returns {string[]}
 */
function readStringArray(record, key) {
  const value = record[key];
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
    throw new Error(`"${key}" debe ser una lista de textos`);
  }
  return value;
}

/* ---------------------------- Normalización ---------------------------- */

/**
 * @param {unknown} raw
 * @returns {Category}
 */
function parseCategory(raw) {
  if (!isRecord(raw)) {
    throw new Error("categoría inválida");
  }
  /** @type {Category} */
  const category = { id: requireString(raw, "id"), name: requireString(raw, "name") };
  if (typeof raw.parent === "string") {
    category.parent = raw.parent;
  }
  return category;
}

/**
 * @param {unknown} raw
 * @returns {ProductVariant[]}
 */
function parseVariants(raw) {
  if (raw === undefined) {
    return [{ ...SINGLE_VARIANT }];
  }
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('"variants" debe ser una lista no vacía');
  }

  return raw.map((item) => {
    if (!isRecord(item)) {
      throw new Error("variante inválida");
    }
    /** @type {ProductVariant} */
    const variant = { id: requireString(item, "id"), label: requireString(item, "label") };
    if (typeof item.color === "string" && HEX_COLOR.test(item.color)) {
      variant.color = item.color;
    }
    if (typeof item.image === "string" && item.image.trim() !== "") {
      variant.image = item.image;
    }
    if (typeof item.thumbnail === "string" && item.thumbnail.trim() !== "") {
      variant.thumbnail = item.thumbnail;
    }
    // Precio propio (otra presentación) y «agotado» de esta variante: ambos opcionales.
    const ownPrice = readOwnPrice(item.price);
    if (ownPrice !== undefined) {
      variant.price = ownPrice;
    }
    if (item.soldOut === true) {
      variant.soldOut = true;
    }
    return variant;
  });
}

/**
 * @param {unknown} raw
 * @returns {Array<[string, string]>}
 */
function parseSpecs(raw) {
  if (raw === undefined) {
    return [];
  }
  if (!Array.isArray(raw)) {
    throw new Error('"specs" debe ser una lista de pares');
  }
  return raw.map((pair) => {
    if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== "string" || typeof pair[1] !== "string") {
      throw new Error('cada elemento de "specs" debe ser ["característica", "valor"]');
    }
    return [pair[0], pair[1]];
  });
}

/**
 * @param {unknown} raw
 * @param {ReadonlySet<string>} categoryIds
 * @param {Date} now  Para decidir si la oferta sigue vigente.
 * @returns {Product}
 */
function parseProduct(raw, categoryIds, now) {
  if (!isRecord(raw)) {
    throw new Error("producto inválido");
  }

  const category = requireString(raw, "category");
  if (!categoryIds.has(category)) {
    throw new Error(`la categoría "${category}" no existe`);
  }

  const images = readStringArray(raw, "images");
  if (images.length === 0) {
    throw new Error('"images" necesita al menos una imagen');
  }

  /** @type {Product} */
  const product = {
    id: requireString(raw, "id"),
    slug: requireString(raw, "slug"),
    name: requireString(raw, "name"),
    brand: requireString(raw, "brand"),
    category,
    price: Math.round(requireNumber(raw, "price", 0)),
    rating: Math.min(5, requireNumber(raw, "rating", 0)),
    reviews: Math.round(requireNumber(raw, "reviews", 0)),
    stock: Math.round(requireNumber(raw, "stock", 0)),
    createdAt: requireString(raw, "createdAt"),
    tags: readStringArray(raw, "tags"),
    description: optionalString(raw, "description"),
    specs: parseSpecs(raw.specs),
    thumbnail: typeof raw.thumbnail === "string" ? raw.thumbnail : images[0],
    images,
    variantName: typeof raw.variantName === "string" ? raw.variantName : "Opción",
    variants: parseVariants(raw.variants),
  };

  if (typeof raw.hoverThumbnail === "string" && raw.hoverThumbnail.trim() !== "") {
    product.hoverThumbnail = raw.hoverThumbnail;
  }

  // Oferta: si venció su fecha, vale el precio normal y la oferta desaparece (ver js/domain/sale-window.js).
  const compareAt = typeof raw.compareAt === "number" ? Math.round(raw.compareAt) : undefined;
  const saleEndsAt = isValidDate(raw.saleEndsAt) ? raw.saleEndsAt : undefined;
  const effective = effectivePrice({ price: product.price, compareAt, saleEndsAt }, now);
  product.price = effective.price;
  if (effective.compareAt !== undefined) {
    product.compareAt = effective.compareAt;
  }
  if (effective.saleEndsAt !== undefined) {
    product.saleEndsAt = effective.saleEndsAt;
  }

  // Precio por mayor: solo los escalones que de verdad rebajan el precio normal del producto.
  const wholesale = readWholesale(raw.wholesale, product.compareAt ?? product.price);
  if (wholesale.length > 0) {
    product.wholesale = wholesale;
  }

  // Destacado y oculto: dos marcas opcionales que pone el panel.
  if (raw.featured === true) {
    product.featured = true;
  }
  if (raw.hidden === true) {
    product.hidden = true;
  }

  return product;
}

/* ---------------------------- Carga ---------------------------- */

/**
 * Descarga y valida el catálogo.
 * @param {string} url
 * @param {Promise<Response>} [underway]  La respuesta, si ya se pidió por adelantado (js/boot/early-data.js).
 * @param {ParseOptions} [options]  Cómo leerlo; el panel pide aquí conservar los productos ocultos.
 * @returns {Promise<Catalog>}
 * @throws {Error} si no se puede descargar o la estructura general es inválida.
 */
export async function loadCatalog(url, underway, options = {}) {
  const response = await (underway ?? fetch(url, { headers: { Accept: "application/json" } }));
  if (!response.ok) {
    throw new Error(`No se pudo cargar el catálogo (${response.status}).`);
  }

  /** @type {unknown} */
  const data = await response.json();
  return parseCatalog(data, options);
}

/**
 * @typedef {Object} ParseOptions
 * @property {Date} [now]  Momento para el que se calculan las ofertas vigentes (por defecto, ahora).
 * @property {(position: number, reason: string) => void} [onDiscard]
 *   Aviso por cada producto descartado (posición desde 1). Por defecto se escribe en la consola.
 * @property {boolean} [includeHidden]
 *   true: conserva los productos ocultos. Solo lo pide el panel, que es donde se editan; la tienda y
 *   el servidor leen el catálogo sin ellos, así un producto oculto no tiene tarjeta, ni ficha, ni
 *   página, ni sale en el buscador o en el mapa del sitio, ni se puede pedir.
 */

/**
 * Valida y normaliza un catálogo ya leído como JSON, venga de donde venga
 * (el propio sitio, la API de GitHub en el panel o el servidor).
 * @param {unknown} data
 * @param {ParseOptions} [options]
 * @returns {Catalog}
 * @throws {Error} si la estructura general es inválida.
 */
export function parseCatalog(data, options = {}) {
  if (!isRecord(data) || !Array.isArray(data.categories) || !Array.isArray(data.products)) {
    throw new Error("El catálogo no tiene las listas «categories» y «products».");
  }
  const now = options.now ?? new Date();
  const onDiscard = options.onDiscard
    ?? ((position, reason) => console.warn(`[catálogo] Producto n.º ${position} descartado: ${reason}.`));

  const categories = data.categories.map(parseCategory);
  const categoryIds = new Set(categories.map((category) => category.id));

  /** @type {Product[]} */
  const products = [];
  const seenSlugs = new Set();
  const seenIds = new Set();

  data.products.forEach((raw, index) => {
    try {
      const product = parseProduct(raw, categoryIds, now);
      // Un producto oculto no existe para la tienda: ni ocupa su enlace ni cuenta entre los más pedidos.
      if (product.hidden === true && options.includeHidden !== true) {
        return;
      }
      if (seenSlugs.has(product.slug)) {
        throw new Error(`el slug "${product.slug}" está repetido`);
      }
      // Dos productos con el mismo id se pisarían en la lista del cliente y en los favoritos.
      if (seenIds.has(product.id)) {
        throw new Error(`el id "${product.id}" está repetido`);
      }
      seenSlugs.add(product.slug);
      seenIds.add(product.id);
      products.push(product);
    } catch (error) {
      onDiscard(index + 1, error instanceof Error ? error.message : String(error));
    }
  });

  return { categories, products, popular: parsePopular(data.popular, seenIds) };
}

/**
 * Lee la lista de productos más pedidos: solo ids de productos que existen,
 * sin repetir. Un catálogo que no la trae (o la trae mal) no tiene ninguno.
 * @param {unknown} raw
 * @param {ReadonlySet<unknown>} productIds
 * @returns {string[]}
 */
function parsePopular(raw, productIds) {
  if (!Array.isArray(raw)) {
    return [];
  }
  /** @type {string[]} */
  const popular = [];
  for (const id of raw) {
    if (typeof id === "string" && productIds.has(id) && !popular.includes(id)) {
      popular.push(id);
    }
  }
  return popular.slice(0, POPULAR_MAX);
}
