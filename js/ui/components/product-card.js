// @ts-check

/**
 * @file Tarjeta de producto del catálogo.
 * Responsabilidad única: construir el elemento de un producto. No escucha el
 * estado: quien la crea (js/ui/product-grid.js) decide cuándo volver a pintarla
 * y delega los clics con data-action.
 */

import { el } from "../../lib/dom.js";
import { discountPercent } from "../../lib/format.js";
import { productPath } from "../../core/router.js";
import { createProductImage } from "./product-image.js";
import { createRating } from "./rating.js";
import { createPrice } from "./price.js";
import { LOW_STOCK_THRESHOLD } from "../../data/commerce-rules.js";

/** @typedef {import("../../types.js").Product} Product */

/**
 * @typedef {Object} CardOptions
 * @property {boolean} isFavorite
 * @property {string} categoryName
 * @property {boolean} [eager]  true para las primeras tarjetas visibles (mejora el LCP).
 */

/**
 * Icono de corazón compartido por tarjeta y ficha.
 * @returns {SVGSVGElement}
 */
export function createHeartIcon() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z");
  svg.appendChild(path);
  return svg;
}

/**
 * Etiquetas de estado (rebaja, agotado, últimas unidades).
 * @param {Product} product
 * @returns {HTMLElement[]}
 */
function createBadges(product) {
  /** @type {HTMLElement[]} */
  const badges = [];

  if (product.compareAt !== undefined) {
    const percent = discountPercent(product.price, product.compareAt);
    badges.push(el("span", { className: "badge badge--sale mono", text: `Rebaja −${percent} %` }));
  }

  if (product.stock <= 0) {
    badges.push(el("span", { className: "badge badge--muted mono", text: "Agotado" }));
  } else if (product.stock <= LOW_STOCK_THRESHOLD) {
    badges.push(el("span", { className: "badge badge--warning mono", text: `Quedan ${product.stock}` }));
  }

  return badges;
}

/**
 * Resumen de las opciones: puntos de color o lista de tallas.
 * @param {Product} product
 * @returns {HTMLElement | null}
 */
function createVariantSummary(product) {
  if (product.variants.length < 2) {
    return null;
  }

  const labels = product.variants.map((variant) => variant.label);
  const allHaveColor = product.variants.every((variant) => variant.color !== undefined);

  if (!allHaveColor) {
    return el("p", { className: "product-card__variants mono", text: `${product.variantName}: ${labels.join(", ")}` });
  }

  return el(
    "ul",
    { className: "swatch-dots", attrs: { "aria-label": `${labels.length} colores: ${labels.join(", ")}` } },
    product.variants.map((variant) =>
      el("li", { className: "swatch-dots__dot", attrs: { title: variant.label }, styles: { "--swatch": variant.color ?? "transparent" } }),
    ),
  );
}

/**
 * @param {Product} product
 * @param {CardOptions} options
 * @returns {HTMLLIElement}
 */
export function createProductCard(product, options) {
  // Dirección real (/p/…): Google la sigue; un clic normal abre la ficha sin recargar (internal-links.js).
  const href = productPath(product.slug);
  const soldOut = product.stock <= 0;
  const titleId = `card-title-${product.id}`;

  // La segunda foto no se descarga hasta el primer paso del cursor (ver product-grid.js).
  /** @type {Record<string, string>} */
  const mediaDataset = {};
  if (product.hoverThumbnail !== undefined) {
    mediaDataset.hoverSrc = product.hoverThumbnail;
  }
  const media = el("a", { className: "product-card__media", attrs: { href, tabindex: -1, "aria-hidden": "true" }, dataset: { ...mediaDataset, photoFrame: "" } }, [
    createProductImage(product.thumbnail, { eager: options.eager }),
    el("span", { className: "product-card__badges" }, createBadges(product)),
  ]);

  const favorite = el(
    "button",
    {
      className: "product-card__fav icon-button",
      attrs: {
        type: "button",
        "aria-pressed": String(options.isFavorite),
        "aria-label": options.isFavorite ? `Quitar ${product.name} de favoritos` : `Guardar ${product.name} en favoritos`,
      },
      dataset: { action: "favorite", productId: product.id },
    },
    [createHeartIcon()],
  );

  const addButton = el("button", {
    className: "button button--small product-card__add",
    text: soldOut ? "Agotado" : "Añadir",
    attrs: {
      type: "button",
      disabled: soldOut,
      "aria-describedby": titleId,
    },
    dataset: { action: "add", productId: product.id },
  });

  const body = el("div", { className: "product-card__body" }, [
    el("p", { className: "product-card__meta mono" }, [
      el("span", { text: product.brand }),
      el("span", { className: "product-card__category", text: options.categoryName }),
    ]),
    el("h3", { className: "product-card__title", attrs: { id: titleId } }, [
      el("a", { className: "product-card__link", text: product.name, attrs: { href } }),
    ]),
    // Sin reseñas reales no se muestran estrellas.
    product.reviews > 0 ? createRating(product.rating, product.reviews) : null,
    el("p", { className: "product-card__desc", text: product.description }),
    createVariantSummary(product),
    el("div", { className: "product-card__foot" }, [createPrice(product), addButton]),
  ]);

  return el("li", { className: "product-card", dataset: { productId: product.id } }, [
    el("article", { className: "product-card__inner", attrs: { "aria-labelledby": titleId } }, [media, favorite, body]),
  ]);
}

/**
 * Tarjeta mínima (dibujo, nombre y precio) para relacionados y vistos hace poco.
 * @param {Product} product
 * @returns {HTMLLIElement}
 */
export function createMiniCard(product) {
  return el("li", { className: "mini-card" }, [
    el("a", { className: "mini-card__link", attrs: { href: productPath(product.slug) }, dataset: { slug: product.slug } }, [
      el("span", { className: "mini-card__media", dataset: { photoFrame: "" } }, [createProductImage(product.thumbnail)]),
      el("span", { className: "mini-card__name", text: product.name }),
      createPrice(product),
    ]),
  ]);
}
