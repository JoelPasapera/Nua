// @ts-check

/**
 * @file Datos de un producto para las páginas del servidor.
 * Responsabilidad única: describir un producto para las vistas previas de
 * WhatsApp y Facebook y para los buscadores (datos estructurados).
 * Los productos llegan ya validados y con el precio de hoy (server/catalog-view.js).
 * Funciones puras, sin red: se prueban en Node.
 */

import { isSoldOut, isVariantAvailable } from "../js/domain/availability.js";
import { hasOwnPrices, listPrice, shownPrice, shownPriceText } from "../js/domain/line-price.js";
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
  // El precio anunciado: «S/ 17.00» o, si las variantes cuestan distinto, «Desde S/ 10.00».
  const shown = shownPrice(product);
  const parts = [shownPriceText(product, soles)];
  if (shown.compareAt !== undefined) {
    parts[0] += ` (antes ${soles(shown.compareAt)}, −${discountPercent(shown.cents, shown.compareAt)} %)`;
    if (product.saleEndsAt !== undefined) {
      parts.push(`Oferta hasta el ${formatSaleEnd(product.saleEndsAt)}`);
    }
  }
  if (isSoldOut(product)) {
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

/** Importe en el formato de schema.org: "17.00". */
/** @param {number} cents */
function schemaPrice(cents) {
  return (cents / 100).toFixed(2);
}

/**
 * La oferta de un producto para schema.org.
 *
 * - Un solo precio: una `Offer`, como siempre.
 * - Variantes con precios distintos: una `AggregateOffer` con el más bajo y el
 *   más alto de las que se pueden pedir. Anunciar un único precio sería falso
 *   para la mitad de ellas, y Google lo compara con lo que ve en la página.
 *
 * @param {Product} product
 * @param {string} url
 * @returns {Record<string, unknown>}
 */
function productOffer(product, url) {
  const availability = isSoldOut(product) ? "https://schema.org/OutOfStock" : "https://schema.org/InStock";
  const seller = { "@type": "Organization", name: STORE_NAME };
  const shown = shownPrice(product);

  if (shown.isFrom) {
    const available = product.variants.filter((variant) => isVariantAvailable(product, variant));
    const counted = available.length > 0 ? available : product.variants;
    const prices = counted.map((variant) => listPrice(product, variant));
    return {
      "@type": "AggregateOffer",
      url,
      priceCurrency: "PEN",
      lowPrice: schemaPrice(Math.min(...prices)),
      highPrice: schemaPrice(Math.max(...prices)),
      offerCount: counted.length,
      availability,
      itemCondition: "https://schema.org/NewCondition",
      seller,
    };
  }

  /** @type {Record<string, unknown>} */
  const offer = {
    "@type": "Offer",
    url,
    priceCurrency: "PEN",
    price: schemaPrice(shown.cents),
    availability,
    itemCondition: "https://schema.org/NewCondition",
    seller,
  };
  // La fecha de fin solo vale si el precio anunciado es el de la oferta del producto.
  if (product.saleEndsAt !== undefined && !hasOwnPrices(product)) {
    offer.priceValidUntil = product.saleEndsAt;
  }
  return offer;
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
  const offer = productOffer(product, url);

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
