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
 * Funciones puras: se prueban en Node.
 */

import { escapeHtml, tag } from "./html.js";
import { namedWithOwnBackground } from "../js/domain/photo-name.js";
import { cardBadges, departmentNavItems, showcaseTiles, variantSummary, visibleDepartments } from "../js/domain/storefront.js";
import { formatMoney, formatRating, ratingLabel } from "../js/lib/format.js";
import { HEART_PATH } from "../js/lib/icons.js";
import { categoryPagePath, productPath } from "../js/core/router.js";

/** @typedef {import("../js/types.js").Product} Product */
/** @typedef {import("../js/domain/catalog-repository.js").CatalogRepository} CatalogRepository */

/** Tarjetas cuya foto se carga sin esperar (las mismas que en js/ui/product-grid.js). */
export const EAGER_CARDS = 4;

/**
 * Foto de producto, como js/ui/components/product-image.js.
 *
 * Una foto cuyo nombre dice que trae fondo propio (js/domain/photo-name.js)
 * sale ya marcada «a sangre»: la hoja de estilos la pinta ocupando su recuadro
 * desde el primer momento, sin esperar al JavaScript.
 * @param {string} src
 * @param {number} size
 * @param {boolean} eager
 * @returns {string}
 */
function productImageHtml(src, size, eager) {
  return tag("img", {
    class: "product-img",
    src,
    alt: "",
    width: size,
    height: size,
    loading: eager ? "eager" : "lazy",
    decoding: "async",
    fetchpriority: eager ? "high" : null,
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
  const hasDiscount = product.compareAt !== undefined && product.compareAt > product.price;
  const current = tag("span", { class: hasDiscount ? "price__current price__current--sale" : "price__current" }, escapeHtml(formatMoney(product.price)));
  const before = hasDiscount && product.compareAt !== undefined
    ? tag("s", { class: "price__before" }, tag("span", { class: "visually-hidden" }, "Antes: ") + escapeHtml(formatMoney(product.compareAt)))
    : "";
  return tag("p", { class: "price price--s" }, current + before);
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
 * @param {{ categoryName: string, eager: boolean }} options
 * @returns {string}
 */
export function productCardHtml(product, options) {
  const href = productPath(product.slug);
  const soldOut = product.stock <= 0;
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
  }, productImageHtml(product.thumbnail, 360, options.eager) + tag("span", { class: "product-card__badges" }, badges));

  const favorite = tag("button", {
    class: "product-card__fav icon-button",
    type: "button",
    "aria-pressed": "false",
    "aria-label": `Guardar ${product.name} en favoritos`,
    "data-action": "favorite",
    "data-product-id": product.id,
  }, tag("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, tag("path", { d: HEART_PATH })));

  const addButton = tag("button", {
    class: "button button--small product-card__add",
    type: "button",
    disabled: soldOut,
    "aria-describedby": titleId,
    "data-action": "add",
    "data-product-id": product.id,
  }, soldOut ? "Agotado" : "Añadir");

  const body = tag("div", { class: "product-card__body" },
    tag("p", { class: "product-card__meta mono" },
      tag("span", {}, escapeHtml(product.brand)) + tag("span", { class: "product-card__category" }, escapeHtml(options.categoryName)))
    + tag("h3", { class: "product-card__title", id: titleId }, tag("a", { class: "product-card__link", href }, escapeHtml(product.name)))
    + (product.reviews > 0 ? ratingHtml(product) : "")
    + tag("p", { class: "product-card__desc" }, escapeHtml(product.description))
    + variantSummaryHtml(product)
    + tag("div", { class: "product-card__foot" }, priceHtml(product) + addButton));

  return tag("li", { class: "product-card", "data-product-id": product.id },
    tag("article", { class: "product-card__inner", "aria-labelledby": titleId }, media + favorite + body));
}

/**
 * Tarjetas de una lista de productos, en orden.
 * @param {readonly Product[]} products
 * @param {CatalogRepository} repository
 * @returns {string}
 */
export function productGridHtml(products, repository) {
  return products
    .map((product, index) => productCardHtml(product, {
      categoryName: repository.categoriesById.get(product.category)?.name ?? "",
      eager: index < EAGER_CARDS,
    }))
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
 * @returns {string}
 */
export function showcaseHtml(repository) {
  return showcaseTiles(repository)
    .map((tile) => tag("li", {}, tag("button", {
      class: "showcase__tile",
      type: "button",
      "aria-label": `${tile.name}: ${tile.countLabel}`,
      "data-department": tile.id,
    },
    tag("span", { class: "showcase__collage", "aria-hidden": "true" }, tile.thumbnails.map((thumbnail) => productImageHtml(thumbnail, 120, false)).join(""))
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
 * Enlaces del pie a cada departamento (los mismos que js/ui/footer-categories.js).
 * @param {CatalogRepository} repository
 * @returns {string}
 */
export function footerLinksHtml(repository) {
  return visibleDepartments(repository)
    .map((department) => tag("a", { href: categoryPagePath(department.id) }, escapeHtml(department.name)))
    .join("");
}
