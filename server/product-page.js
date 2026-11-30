// @ts-check

/**
 * @file Datos de un producto para las páginas del servidor.
 * Responsabilidad única: describir un producto para las vistas previas de
 * WhatsApp y Facebook y para los buscadores (datos estructurados).
 * Los productos llegan ya validados y con el precio de hoy (server/catalog-view.js).
 * Funciones puras, sin red: se prueban en Node.
 */

import { formatSaleEnd } from "../js/domain/sale-window.js";
import { STORE_NAME } from "../js/domain/seo-text.js";
import { discountPercent, soles } from "../js/lib/format.js";

/** @typedef {import("../js/types.js").Product} Product */

export { STORE_NAME, soles };
export { escapeHtml } from "./html.js";

/**
 * Descripción corta para la vista previa: precio, oferta y primera frase.
 * @param {Product} product
 * @returns {string}
 */
export function shareDescription(product) {
  const parts = [soles(product.price)];
  if (product.compareAt !== undefined && product.compareAt > product.price) {
    parts[0] += ` (antes ${soles(product.compareAt)}, −${discountPercent(product.price, product.compareAt)} %)`;
    if (product.saleEndsAt !== undefined) {
      parts.push(`Oferta hasta el ${formatSaleEnd(product.saleEndsAt)}`);
    }
  }
  if (product.stock <= 0) {
    parts.push("Agotado por ahora");
  }
  const text = product.description.trim();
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
 * @param {Product} product
 * @param {string} origin
 * @param {string} [categoryName]     "Jabones y baño › Jabón en barra".
 * @returns {Record<string, unknown>}
 */
export function productStructuredData(product, origin, categoryName) {
  const url = `${origin}/p/${encodeURIComponent(product.slug)}`;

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
    image: product.images.map((image) => absoluteUrl(origin, image)),
    description: product.description.trim() || shareDescription(product),
    brand: { "@type": "Brand", name: product.brand },
    sku: product.id,
    offers: offer,
  };
  if (categoryName !== undefined) {
    data.category = categoryName;
  }
  return data;
}
