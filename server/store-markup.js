// @ts-check

/**
 * @file Piezas de la tienda escritas en el servidor.
 * Responsabilidad única: escribir en HTML las mismas piezas que el navegador
 * crea al cargar (tarjetas de producto, barra de departamentos, escaparate y
 * fichas de filtro), con la misma estructura y las mismas clases.
 *
 * Por qué importa que sean idénticas: el cliente recibe la página ya pintada
 * y, al cargar el JavaScript, cada pieza se sustituye por su versión
 * interactiva. Si ocupan lo mismo, no se nota; si no, la página «salta»
 * (Google lo mide como CLS). El contenido sale de js/domain/storefront.js en
 * los dos lados; aquí solo cambia la forma de escribirlo.
 *
 * Piezas espejo en el navegador:
 *   productCardHtml   ↔ js/ui/components/product-card.js
 *   departmentNavHtml ↔ js/ui/department-nav.js
 *   showcaseHtml      ↔ js/ui/department-showcase.js
 *   chipHtml          ↔ js/ui/catalog-toolbar.js
 *   popularHtml       ↔ js/ui/popular-row.js (y miniCardHtml ↔ createMiniCard)
 *   howToBuyHtml      ↔ js/ui/how-to-buy.js
 *   purchaseNotesHtml ↔ js/ui/components/purchase-notes.js
 *   homeHeadingHtml   ↔ js/ui/page-meta.js (el titular de la portada)
 * Funciones puras: se prueban en Node.
 */

import { escapeHtml, tag } from "./html.js";
import { shownPrice } from "../js/domain/line-price.js";
import { namedWithOwnBackground } from "../js/domain/photo-name.js";
import { purchaseDetails, purchaseSteps } from "../js/domain/purchase-info.js";
import {
  cardBadges,
  cardButton,
  cardPhotoLoading,
  cardWholesaleNote,
  departmentNavItems,
  popularPhotoLoading,
  popularRow,
  showcasePhotoLoading,
  showcaseTiles,
  variantSummary,
  visibleDepartments,
} from "../js/domain/storefront.js";
import { formatMoney, formatRating, ratingLabel } from "../js/lib/format.js";
import { HEART_PATH, SCRIBBLE_PATH, SCRIBBLE_VIEWBOX } from "../js/lib/icons.js";
import { categoryPagePath, productPath } from "../js/core/router.js";

/** @typedef {import("../js/types.js").Product} Product */
/** @typedef {import("../js/domain/catalog-repository.js").CatalogRepository} CatalogRepository */
/** @typedef {import("../js/domain/storefront.js").PhotoLoading} PhotoLoading */
/** @typedef {import("../js/domain/purchase-info.js").PurchaseDetail} PurchaseDetail */
/** @typedef {import("../js/data/store-settings.js").StoreSettings} StoreSettings */

/**
 * Foto de producto, como js/ui/components/product-image.js.
 *
 * Una foto cuyo nombre dice que trae fondo propio (js/domain/photo-name.js)
 * sale ya marcada «a sangre»: la hoja de estilos la pinta ocupando su recuadro
 * desde el primer momento, sin esperar al JavaScript.
 * @param {string} src
 * @param {number} size
 * @param {PhotoLoading} loading  Cuándo se pide (js/domain/storefront.js).
 * @returns {string}
 */
function productImageHtml(src, size, loading) {
  return tag("img", {
    class: "product-img",
    src,
    alt: "",
    width: size,
    height: size,
    loading: loading === "lazy" ? "lazy" : "eager",
    decoding: "async",
    fetchpriority: loading === "first" ? "high" : null,
    draggable: "false",
    "data-photo-bleed": namedWithOwnBackground(src) ? "true" : null,
  });
}

/**
 * Precio con el anterior tachado, como js/ui/components/price.js.
 * @param {Product} product
 * @returns {string}
 */
function priceHtml(product) {
  const shown = shownPrice(product);
  const hasDiscount = shown.compareAt !== undefined;
  // Si las variantes cuestan distinto, el más bajo con «Desde» delante.
  const from = shown.isFrom ? tag("span", { class: "price__from" }, "Desde ") : "";
  const current = tag("span", { class: hasDiscount ? "price__current price__current--sale" : "price__current" }, escapeHtml(formatMoney(shown.cents)));
  const before = shown.compareAt !== undefined
    ? tag("s", { class: "price__before" }, tag("span", { class: "visually-hidden" }, "Antes: ") + escapeHtml(formatMoney(shown.compareAt)))
    : "";
  return tag("p", { class: "price price--s" }, from + current + before);
}

/**
 * Valoración, como js/ui/components/rating.js. El relleno de las estrellas lo
 * pone el navegador (va en una propiedad de estilo, que aquí no se puede escribir).
 * @param {Product} product
 * @returns {string}
 */
function ratingHtml(product) {
  return tag("p", { class: "rating", "aria-label": ratingLabel(product.rating, product.reviews), role: "img" },
    tag("span", { class: "rating__stars", "aria-hidden": "true" }, tag("span", { class: "rating__fill" }))
    + tag("span", { class: "rating__value mono", "aria-hidden": "true" }, formatRating(product.rating))
    + tag("span", { class: "rating__count", "aria-hidden": "true" }, `(${product.reviews})`));
}

/**
 * Precio por mayor de la tarjeta: su primer escalón («6 o más: S/ 16.00 c/u»),
 * igual que en js/ui/components/product-card.js.
 * @param {Product} product
 * @returns {string}
 */
function wholesaleNoteHtml(product) {
  const note = cardWholesaleNote(product);
  return note === null ? "" : tag("p", { class: "product-card__wholesale mono" }, escapeHtml(note));
}

/**
 * Resumen de variantes de la tarjeta. Los puntos de color llegan sin color
 * (también es una propiedad de estilo) y el navegador se lo pone.
 * @param {Product} product
 * @returns {string}
 */
function variantSummaryHtml(product) {
  const summary = variantSummary(product);
  if (summary === null) {
    return "";
  }
  if (summary.kind === "text") {
    return tag("p", { class: "product-card__variants mono" }, escapeHtml(summary.text));
  }
  return tag("ul", { class: "swatch-dots", "aria-label": summary.label },
    summary.dots.map((dot) => tag("li", { class: "swatch-dots__dot", title: dot.title })).join(""));
}

/**
 * Tarjeta de producto, idéntica a la que crea createProductCard().
 * @param {Product} product
 * @param {{ categoryName: string, photoLoading: PhotoLoading }} options
 * @returns {string}
 */
export function productCardHtml(product, options) {
  const href = productPath(product.slug);
  const titleId = `card-title-${product.id}`;

  const badges = cardBadges(product)
    .map((badge) => tag("span", { class: `badge badge--${badge.tone} mono` }, escapeHtml(badge.text)))
    .join("");
  const media = tag("a", {
    class: "product-card__media",
    href,
    tabindex: -1,
    "aria-hidden": "true",
    "data-hover-src": product.hoverThumbnail ?? null,
    "data-photo-frame": "",
  }, productImageHtml(product.thumbnail, 360, options.photoLoading) + tag("span", { class: "product-card__badges" }, badges));

  const favorite = tag("button", {
    class: "product-card__fav icon-button",
    type: "button",
    "aria-pressed": "false",
    "aria-label": `Guardar ${product.name} en favoritos`,
    "data-action": "favorite",
    "data-product-id": product.id,
  }, tag("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, tag("path", { d: HEART_PATH })));

  // «Añadir», «Elegir» (si hay que escoger variante) o «Agotado»: la misma regla que en el navegador.
  const button = cardButton(product);
  const addButton = tag("button", {
    class: "button button--small product-card__add",
    type: "button",
    disabled: button.disabled,
    "aria-describedby": titleId,
    "data-action": button.action,
    "data-product-id": product.id,
  }, button.label);

  const body = tag("div", { class: "product-card__body" },
    tag("p", { class: "product-card__meta mono" },
      tag("span", {}, escapeHtml(product.brand)) + tag("span", { class: "product-card__category" }, escapeHtml(options.categoryName)))
    + tag("h3", { class: "product-card__title", id: titleId }, tag("a", { class: "product-card__link", href }, escapeHtml(product.name)))
    + (product.reviews > 0 ? ratingHtml(product) : "")
    + tag("p", { class: "product-card__desc" }, escapeHtml(product.description))
    + variantSummaryHtml(product)
    + wholesaleNoteHtml(product)
    + tag("div", { class: "product-card__foot" }, priceHtml(product) + addButton));

  return tag("li", { class: "product-card", "data-product-id": product.id },
    tag("article", { class: "product-card__inner", "aria-labelledby": titleId }, media + favorite + body));
}

/**
 * Tarjetas de una lista de productos, en orden.
 * @param {readonly Product[]} products
 * @param {CatalogRepository} repository
 * @param {boolean} showcaseVisible  true si encima va el escaparate: entonces ninguna tarjeta adelanta su foto.
 * @returns {string}
 */
export function productGridHtml(products, repository, showcaseVisible) {
  return products
    .map((product, index) => productCardHtml(product, {
      categoryName: repository.categoriesById.get(product.category)?.name ?? "",
      photoLoading: cardPhotoLoading(index, showcaseVisible),
    }))
    .join("");
}

/**
 * Tarjeta mínima (foto, nombre y precio), idéntica a la que crea createMiniCard().
 * @param {Product} product
 * @param {PhotoLoading} photoLoading
 * @returns {string}
 */
export function miniCardHtml(product, photoLoading) {
  return tag("li", { class: "mini-card" },
    tag("a", { class: "mini-card__link", href: productPath(product.slug), "data-slug": product.slug },
      tag("span", { class: "mini-card__media", "data-photo-frame": "" }, productImageHtml(product.thumbnail, 360, photoLoading))
        + tag("span", { class: "mini-card__name" }, escapeHtml(product.name))
        + priceHtml(product)));
}

/**
 * Fila «Lo más pedido» (el contenido de su lista). "" si aún no hay datos suficientes.
 * @param {CatalogRepository} repository
 * @param {boolean} visible  false si la página abre filtrada: la fila va oculta y no debe descargar fotos.
 * @returns {string}
 */
export function popularHtml(repository, visible) {
  return popularRow(repository)
    .map((product, index) => miniCardHtml(product, popularPhotoLoading(index, visible)))
    .join("");
}

/**
 * Barra de departamentos, con el botón activo ya marcado.
 * @param {CatalogRepository} repository
 * @param {string} activeDepartment  "" en la portada (queda marcado «Todo»).
 * @returns {string}
 */
export function departmentNavHtml(repository, activeDepartment) {
  const buttons = departmentNavItems(repository).map((entry) => {
    const isOffers = entry.kind === "offers";
    const department = entry.kind === "department" ? entry.department : "";
    return tag("li", {}, tag("button", {
      class: "departments__btn",
      type: "button",
      // «Ofertas» es un filtro aparte: al abrir una página nunca está activo.
      "aria-pressed": String(!isOffers && department === activeDepartment),
      "data-department": isOffers ? null : department,
      "data-offers": isOffers ? "" : null,
    }, escapeHtml(entry.label)));
  });
  return tag("ul", { class: "departments__list" }, buttons.join(""));
}

/**
 * Tarjetas del escaparate «Compra por categoría» (el contenido de su lista).
 * @param {CatalogRepository} repository
 * @param {boolean} visible  false si la página abre filtrada: el escaparate va oculto y no debe descargar fotos.
 * @returns {string}
 */
export function showcaseHtml(repository, visible) {
  return showcaseTiles(repository)
    .map((tile, index) => tag("li", {}, tag("button", {
      class: "showcase__tile",
      type: "button",
      "aria-label": `${tile.name}: ${tile.countLabel}`,
      "data-department": tile.id,
    },
    tag("span", { class: "showcase__collage", "aria-hidden": "true" }, tile.thumbnails.map((thumbnail) => productImageHtml(thumbnail, 120, showcasePhotoLoading(index, visible))).join(""))
      + tag("span", { class: "showcase__name" }, escapeHtml(tile.name))
      + (tile.detail === "" ? "" : tag("span", { class: "showcase__detail" }, escapeHtml(tile.detail)))
      + tag("span", { class: "showcase__count mono" }, escapeHtml(tile.countLabel)))))
    .join("");
}

/**
 * Ficha de un filtro activo (en una página de categoría, la propia categoría).
 * @param {string} label
 * @returns {string}
 */
export function chipHtml(label) {
  return tag("li", {}, tag("button", { class: "chip", type: "button", "aria-label": `Quitar filtro: ${label}` },
    escapeHtml(label) + tag("span", { class: "chip__x", "aria-hidden": "true" }, "×")));
}

/**
 * Datos de compra como lista de «dato: valor», igual que js/ui/components/purchase-notes.js.
 * @param {readonly PurchaseDetail[]} details
 * @returns {string} "" si no hay ningún dato.
 */
export function purchaseNotesHtml(details) {
  if (details.length === 0) {
    return "";
  }
  const rows = details.map((detail) => tag("div", { class: "purchase-notes__row" },
    tag("dt", { class: "purchase-notes__label mono" }, escapeHtml(detail.label))
      + tag("dd", { class: "purchase-notes__text" }, escapeHtml(detail.text))));
  return tag("dl", { class: "purchase-notes" }, rows.join(""));
}

/**
 * Bloque «Cómo comprar»: los pasos y, si la tienda los escribió, las entregas y pagos.
 * Idéntico al que crea js/ui/how-to-buy.js.
 * @param {StoreSettings} settings
 * @returns {string}
 */
export function howToBuyHtml(settings) {
  const steps = purchaseSteps(settings).map((step) => tag("li", { class: "how-to-buy__step" },
    tag("strong", { class: "how-to-buy__step-title" }, escapeHtml(step.title))
      + tag("span", { class: "how-to-buy__step-text" }, escapeHtml(step.text))));
  const stepsBlock = tag("div", { class: "how-to-buy__steps-block" },
    tag("h2", { class: "how-to-buy__title", id: "how-to-buy-title" }, "Cómo comprar")
      + tag("ol", { class: "how-to-buy__steps" }, steps.join("")));

  const notes = purchaseNotesHtml(purchaseDetails(settings.purchase));
  const detailsBlock = notes === ""
    ? ""
    : tag("div", { class: "how-to-buy__details" }, tag("h3", { class: "how-to-buy__title" }, "Entregas y pagos") + notes);

  return stepsBlock + detailsBlock;
}

/**
 * Titular de la portada: el comienzo y, si la tienda la escribió, la frase
 * final subrayada a mano. Idéntico al que dibuja js/ui/page-meta.js: el mismo
 * texto, un espacio y el mismo <span> con su trazo.
 * @param {import("../js/data/store-settings.js").HomeSettings} home
 * @returns {string}
 */
export function homeHeadingHtml(home) {
  if (home.highlight === "") {
    return escapeHtml(home.heading);
  }
  const stroke = tag("svg", { viewBox: SCRIBBLE_VIEWBOX, preserveAspectRatio: "none", "aria-hidden": "true" }, tag("path", { d: SCRIBBLE_PATH }));
  return `${escapeHtml(home.heading)} ${tag("span", { class: "intro__scribble" }, escapeHtml(home.highlight) + stroke)}`;
}

/**
 * Enlaces del pie a cada departamento (los mismos que js/ui/footer-categories.js).
 * @param {CatalogRepository} repository
 * @returns {string}
 */
export function footerLinksHtml(repository) {
  return visibleDepartments(repository)
    .map((department) => tag("a", { href: categoryPagePath(department.id) }, escapeHtml(department.name)))
    .join("");
}
