// @ts-check

/**
 * @file Tarjeta de producto del catálogo.
 * Responsabilidad única: construir el elemento de un producto. No escucha el
 * estado: quien la crea (js/ui/product-grid.js) decide cuándo volver a pintarla
 * y delega los clics con data-action.
 *
 * El servidor escribe esta misma tarjeta en el HTML de la página
 * (server/store-markup.js → productCardHtml). Si se cambia la estructura o las
 * clases aquí, hay que cambiarlas allí: una diferencia hace que la portada
 * «salte» al cargar. tests/seo.test.js compara las piezas compartidas.
 */

import { el } from "../../lib/dom.js";
import { HEART_PATH } from "../../lib/icons.js";
import { productPath } from "../../core/router.js";
import { cardBadges, cardButton, cardWholesaleNote, variantSummary } from "../../domain/storefront.js";
import { createIcon } from "./icon.js";
import { createProductImage } from "./product-image.js";
import { createRating } from "./rating.js";
import { createPrice } from "./price.js";

/** @typedef {import("../../types.js").Product} Product */

/**
 * @typedef {Object} CardOptions
 * @property {boolean} isFavorite
 * @property {string} categoryName
 * @property {import("../../domain/storefront.js").PhotoLoading} [photoLoading]  Cuándo se pide su foto; por defecto, al acercarse a la pantalla.
 */

/**
 * Icono de corazón compartido por tarjeta y ficha.
 * @returns {SVGSVGElement}
 */
export function createHeartIcon() {
  return createIcon(HEART_PATH);
}

/**
 * Etiquetas de estado (rebaja, agotado, últimas unidades).
 * @param {Product} product
 * @returns {HTMLElement[]}
 */
function createBadges(product) {
  return cardBadges(product).map((badge) => el("span", { className: `badge badge--${badge.tone} mono`, text: badge.text }));
}

/**
 * Resumen de las opciones: puntos de color o lista de tallas.
 * @param {Product} product
 * @returns {HTMLElement | null}
 */
function createVariantSummary(product) {
  const summary = variantSummary(product);
  if (summary === null) {
    return null;
  }
  if (summary.kind === "text") {
    return el("p", { className: "product-card__variants mono", text: summary.text });
  }
  return el(
    "ul",
    { className: "swatch-dots", attrs: { "aria-label": summary.label } },
    summary.dots.map((dot) => el("li", { className: "swatch-dots__dot", attrs: { title: dot.title }, styles: { "--swatch": dot.color } })),
  );
}

/**
 * Precio por mayor de la tarjeta: su primer escalón («6 o más: S/ 16.00 c/u»).
 * @param {Product} product
 * @returns {HTMLElement | null}
 */
function createWholesaleNote(product) {
  const note = cardWholesaleNote(product);
  return note === null ? null : el("p", { className: "product-card__wholesale mono", text: note });
}

/**
 * @param {Product} product
 * @param {CardOptions} options
 * @returns {HTMLLIElement}
 */
export function createProductCard(product, options) {
  // Dirección real (/p/…): Google la sigue; un clic normal abre la ficha sin recargar (internal-links.js).
  const href = productPath(product.slug);
  const titleId = `card-title-${product.id}`;

  // La segunda foto no se descarga hasta el primer paso del cursor (ver product-grid.js).
  /** @type {Record<string, string>} */
  const mediaDataset = {};
  if (product.hoverThumbnail !== undefined) {
    mediaDataset.hoverSrc = product.hoverThumbnail;
  }
  const media = el("a", { className: "product-card__media", attrs: { href, tabindex: -1, "aria-hidden": "true" }, dataset: { ...mediaDataset, photoFrame: "" } }, [
    createProductImage(product.thumbnail, { loading: options.photoLoading }),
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

  // «Añadir», «Elegir» (si hay que escoger variante) o «Agotado»: la misma regla que en el servidor.
  const button = cardButton(product);
  const addButton = el("button", {
    className: "button button--small product-card__add",
    text: button.label,
    attrs: {
      type: "button",
      disabled: button.disabled,
      "aria-describedby": titleId,
    },
    dataset: { action: button.action, productId: product.id },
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
    createWholesaleNote(product),
    el("div", { className: "product-card__foot" }, [createPrice(product), addButton]),
  ]);

  return el("li", { className: "product-card", dataset: { productId: product.id } }, [
    el("article", { className: "product-card__inner", attrs: { "aria-labelledby": titleId } }, [media, favorite, body]),
  ]);
}

/**
 * Tarjeta mínima (dibujo, nombre y precio) para relacionados, vistos hace poco y «Lo más pedido».
 * El servidor escribe la misma en server/store-markup.js (miniCardHtml).
 * @param {Product} product
 * @param {{ photoLoading?: import("../../domain/storefront.js").PhotoLoading }} [options]
 *   photoLoading: cuándo se pide su foto; por defecto, al acercarse a la pantalla.
 * @returns {HTMLLIElement}
 */
export function createMiniCard(product, options = {}) {
  return el("li", { className: "mini-card" }, [
    el("a", { className: "mini-card__link", attrs: { href: productPath(product.slug) }, dataset: { slug: product.slug } }, [
      el("span", { className: "mini-card__media", dataset: { photoFrame: "" } }, [createProductImage(product.thumbnail, { loading: options.photoLoading })]),
      el("span", { className: "mini-card__name", text: product.name }),
      createPrice(product),
    ]),
  ]);
}
