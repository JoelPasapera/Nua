// @ts-check

/**
 * @file Datos de un producto para las páginas del servidor.
 * Responsabilidad única: buscar un producto en el catálogo publicado, aplicarle
 * el precio que vale hoy (ofertas vencidas fuera) y describirlo para las vistas
 * previas de WhatsApp y Facebook y para los buscadores (datos estructurados).
 * Funciones puras, sin red: se prueban en Node.
 */

/**
 * Producto tal como está en data/catalogo.json (solo lo que se usa aquí).
 * @typedef {Object} RawProduct
 * @property {string} [id]
 * @property {string} slug
 * @property {string} [category]
 * @property {string} [thumbnail]  Foto pequeña (360 px).
 * @property {string} name
 * @property {number} price        Céntimos.
 * @property {number} [compareAt]  Céntimos (precio anterior).
 * @property {number} stock
 * @property {string} [description]
 * @property {string} [brand]
 * @property {string[]} [images]
 * @property {string} [saleEndsAt] Último día de la oferta ("AAAA-MM-DD", Lima).
 * @property {string} [shareImage] Tarjeta JPEG de 1200×630 que genera el panel al publicar.
 */

import { effectivePrice, formatSaleEnd, isValidDate } from "../js/domain/sale-window.js";

import { STORE_NAME } from "../js/domain/seo-text.js";

export { STORE_NAME };

/** Caracteres con significado en HTML, y sus entidades. */
const HTML_ESCAPES = /** @type {const} */ ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" });

/**
 * @param {string} text
 * @returns {string}
 */
export function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[/** @type {keyof typeof HTML_ESCAPES} */ (char)]);
}

/**
 * "S/ 12.90" con punto decimal, como en la tienda.
 * @param {number} cents
 * @returns {string}
 */
export function soles(cents) {
  return `S/ ${(cents / 100).toFixed(2)}`;
}

/**
 * Busca un producto por su slug en el JSON del catálogo.
 * @param {unknown} catalog
 * @param {string} slug
 * @returns {RawProduct | null}
 */
export function findProduct(catalog, slug) {
  if (typeof catalog !== "object" || catalog === null || !Array.isArray(/** @type {Record<string, unknown>} */ (catalog).products)) {
    return null;
  }
  const products = /** @type {unknown[]} */ (/** @type {Record<string, unknown>} */ (catalog).products);
  for (const raw of products) {
    if (typeof raw !== "object" || raw === null) {
      continue;
    }
    const product = /** @type {Record<string, unknown>} */ (raw);
    if (product.slug === slug && typeof product.name === "string" && typeof product.price === "number") {
      return /** @type {RawProduct} */ (/** @type {unknown} */ (product));
    }
  }
  return null;
}

/**
 * El producto con el precio que vale ahora (oferta vencida → precio normal).
 * Si venció una oferta, la tarjeta generada al publicar muestra un precio viejo:
 * se deja de usar y se comparte la foto.
 * @param {RawProduct} product
 * @param {Date} now
 * @returns {RawProduct}
 */
export function withCurrentPrice(product, now) {
  const saleEndsAt = isValidDate(product.saleEndsAt) ? product.saleEndsAt : undefined;
  const effective = effectivePrice({ price: product.price, compareAt: product.compareAt, saleEndsAt }, now);
  const expired = product.compareAt !== undefined && effective.compareAt === undefined;
  /** @type {RawProduct} */
  const current = { ...product, price: effective.price };
  delete current.compareAt;
  delete current.saleEndsAt;
  if (effective.compareAt !== undefined) {
    current.compareAt = effective.compareAt;
  }
  if (effective.saleEndsAt !== undefined) {
    current.saleEndsAt = effective.saleEndsAt;
  }
  if (expired) {
    delete current.shareImage;
  }
  return current;
}

/**
 * Descripción corta para la vista previa: precio, oferta y primera frase.
 * @param {RawProduct} product
 * @returns {string}
 */
export function shareDescription(product) {
  const parts = [soles(product.price)];
  if (product.compareAt !== undefined && product.compareAt > product.price) {
    const off = Math.round((1 - product.price / product.compareAt) * 100);
    parts[0] += ` (antes ${soles(product.compareAt)}, −${off} %)`;
    if (product.saleEndsAt !== undefined) {
      parts.push(`Oferta hasta el ${formatSaleEnd(product.saleEndsAt)}`);
    }
  }
  if (product.stock <= 0) {
    parts.push("Agotado por ahora");
  }
  const text = (product.description ?? "").trim();
  if (text !== "") {
    // La primera frase, recortada: las vistas previas muestran unas dos líneas.
    const first = text.split(/(?<=[.!?])\s/)[0];
    parts.push(first.length > 140 ? `${first.slice(0, 137).trimEnd()}…` : first);
  }
  return parts.join(" · ");
}

/**
 * Dirección absoluta de un archivo del sitio ("assets/x.webp" → "https://…/assets/x.webp").
 * @param {string} origin
 * @param {string} path
 * @returns {string}
 */
export function absoluteUrl(origin, path) {
  return `${origin}/${path.replace(/^\/+/, "")}`;
}

/**
 * Datos estructurados schema.org de un producto (Google puede mostrar precio y
 * disponibilidad en sus resultados). No incluye valoraciones: las de ejemplo no
 * son reseñas reales y Google penaliza las reseñas inventadas.
 * @param {RawProduct} product        Ya con el precio actual (withCurrentPrice).
 * @param {string} origin
 * @param {string} [categoryName]     "Jabones y baño › Jabón en barra".
 * @returns {Record<string, unknown>}
 */
export function productStructuredData(product, origin, categoryName) {
  const url = `${origin}/p/${encodeURIComponent(product.slug)}`;
  const images = (product.images ?? []).map((image) => absoluteUrl(origin, image));
  if (images.length === 0) {
    images.push(absoluteUrl(origin, "assets/img/compartir-tienda.jpg"));
  }

  /** @type {Record<string, unknown>} */
  const offer = {
    "@type": "Offer",
    url,
    priceCurrency: "PEN",
    price: (product.price / 100).toFixed(2),
    availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    itemCondition: "https://schema.org/NewCondition",
    seller: { "@type": "Organization", name: STORE_NAME },
  };
  if (product.saleEndsAt !== undefined) {
    offer.priceValidUntil = product.saleEndsAt;
  }

  /** @type {Record<string, unknown>} */
  const data = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    url,
    image: images,
    description: (product.description ?? "").trim() || shareDescription(product),
    brand: { "@type": "Brand", name: product.brand ?? STORE_NAME },
    offers: offer,
  };
  if (product.id !== undefined) {
    data.sku = product.id;
  }
  if (categoryName !== undefined) {
    data.category = categoryName;
  }
  return data;
}
