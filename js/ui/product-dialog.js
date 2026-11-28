// @ts-check

/**
 * @file Ficha de producto en un diálogo modal.
 * Responsabilidad única: mostrar el detalle de un producto cuando la ruta es
 * #/producto/<slug>, permitir elegir variante y cantidad, y añadirlo al carrito.
 *
 * La ruta manda: abrir la ficha es navegar, y cerrarla es volver. Así se puede
 * compartir el enlace de un producto y el botón "Atrás" la cierra.
 */

import { el, requireElement } from "../lib/dom.js";
import { discountPercent } from "../lib/format.js";
import { maxQtyFor } from "../domain/cart.js";
import { FREE_SHIPPING_THRESHOLD, LOW_STOCK_THRESHOLD } from "../data/commerce-rules.js";
import { formatMoney } from "../lib/format.js";
import { closeDialog, openDialog, wireDialogDismiss } from "./components/dialog.js";
import { createRating } from "./components/rating.js";
import { createPrice } from "./components/price.js";
import { createQuantityStepper } from "./components/quantity-stepper.js";
import { createHeartIcon, createMiniCard } from "./components/product-card.js";
import { createGallery } from "./components/gallery.js";
import { deliveryRange, formatDeliveryRange } from "../domain/delivery.js";
import { buildProductHash } from "../core/router.js";

/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("../types.js").ProductVariant} ProductVariant */
/** @typedef {import("../state/context.js").AppContext} AppContext */
/** @typedef {import("./cart-commands.js").CartCommands} CartCommands */

const RELATED_LIMIT = 4;
const DEFAULT_TITLE = "Núa | Aseo personal";

/**
 * Texto de disponibilidad.
 * @param {Product} product
 * @returns {HTMLElement}
 */
function createStockNote(product) {
  if (product.stock <= 0) {
    return el("p", { className: "stock-note stock-note--out", text: "Agotado por ahora. Vuelve pronto." });
  }
  if (product.stock <= LOW_STOCK_THRESHOLD) {
    return el("p", { className: "stock-note stock-note--low", text: `Últimas ${product.stock} unidades.` });
  }
  return el("p", { className: "stock-note stock-note--ok", text: "En stock, sale en 24 horas." });
}

/**
 * Selector de variante con radios nativos (accesibles con flechas por defecto).
 * Si las variantes tienen color se pintan como muestras; si no (tallas), como
 * botones con texto.
 * @param {Product} product
 * @param {ProductVariant} selected
 * @param {(variant: ProductVariant) => void} onSelect
 * @returns {HTMLFieldSetElement | null}
 */
function createVariantPicker(product, selected, onSelect) {
  if (product.variants.length < 2) {
    return null;
  }

  const current = el("span", { className: "variant-picker__current", text: selected.label });

  const options = product.variants.map((variant) => {
    const input = el("input", {
      className: "variant-picker__input",
      attrs: {
        type: "radio",
        name: "variant",
        value: variant.id,
        checked: variant.id === selected.id,
        "aria-label": `${product.variantName} ${variant.label}`,
      },
      on: {
        change: () => {
          current.textContent = variant.label;
          onSelect(variant);
        },
      },
    });

    if (variant.color !== undefined) {
      return el("label", { className: "variant-picker__swatch", attrs: { style: `--swatch: ${variant.color}`, title: variant.label } }, [input]);
    }

    return el("label", { className: "variant-picker__chip mono" }, [
      input,
      el("span", { text: variant.label, attrs: { "aria-hidden": "true" } }),
    ]);
  });

  return el("fieldset", { className: "variant-picker" }, [
    el("legend", { className: "variant-picker__legend" }, [`${product.variantName}: `, current]),
    el("div", { className: "variant-picker__options" }, options),
  ]);
}

/**
 * @param {Product} product
 * @returns {HTMLElement}
 */
function createSpecs(product) {
  const rows = product.specs.flatMap(([term, value]) => [
    el("dt", { text: term }),
    el("dd", { text: value }),
  ]);
  return el("dl", { className: "specs" }, rows);
}

/**
 * Fotos de la galería para una variante: su foto propia primero y después el
 * resto de fotos del producto (la de grupo o el acercamiento).
 * @param {Product} product
 * @param {ProductVariant} variant
 * @returns {string[]}
 */
function imagesFor(product, variant) {
  if (variant.image === undefined) {
    return product.images;
  }
  const others = product.images.filter((src) => src !== variant.image && src !== product.variants[0].image);
  return [variant.image, ...others];
}

/**
 * Botón para compartir el enlace del producto: menú nativo del sistema si existe
 * (móviles), si no copia el enlace al portapapeles.
 * @param {AppContext} ctx
 * @param {Product} product
 * @returns {HTMLButtonElement}
 */
function createShareButton(ctx, product) {
  const url = new URL(buildProductHash(product.slug), location.href).href;

  return el("button", {
    className: "button button--ghost product-detail__share",
    text: "Compartir",
    attrs: { type: "button" },
    on: {
      click: async () => {
        const data = { title: product.name, text: `${product.name} en Núa`, url };
        try {
          if (typeof navigator.share === "function" && navigator.canShare?.(data) !== false) {
            await navigator.share(data);
            return;
          }
          await navigator.clipboard.writeText(url);
          ctx.toast.show("Enlace copiado. Pégalo donde quieras compartirlo.", { tone: "success" });
        } catch (error) {
          // Cancelar el menú de compartir no es un error que haya que mostrar.
          if (error instanceof DOMException && error.name === "AbortError") {
            return;
          }
          ctx.toast.show("No se pudo copiar el enlace. Cópialo desde la barra de direcciones.", { tone: "warning" });
        }
      },
    },
  });
}

/**
 * Migas: marca, departamento y subcategoría. Cada categoría filtra el catálogo.
 * @param {AppContext} ctx
 * @param {Product} product
 * @returns {HTMLElement}
 */
function createBreadcrumb(ctx, product) {
  const department = ctx.repository.departmentOf(product.category);
  /** @type {string[]} */
  const ids = [];
  if (department !== null) {
    ids.push(department);
  }
  if (department !== product.category) {
    ids.push(product.category);
  }

  const links = ids.map((id) =>
    el("button", {
      className: "breadcrumb__link",
      text: ctx.repository.categoriesById.get(id)?.name ?? id,
      attrs: { type: "button" },
      on: {
        click: () => {
          ctx.actions.setCategory(id);
          ctx.navigator.closeProduct();
        },
      },
    }),
  );

  return el("nav", { className: "breadcrumb mono", attrs: { "aria-label": "Ubicación en el catálogo" } }, [
    el("span", { className: "breadcrumb__brand", text: product.brand }),
    ...links.flatMap((link) => [el("span", { className: "breadcrumb__sep", text: "›", attrs: { "aria-hidden": "true" } }), link]),
  ]);
}

/**
 * @param {AppContext} ctx
 * @param {CartCommands} cartCommands
 * @returns {void}
 */
export function initProductDialog(ctx, cartCommands) {
  const dialog = requireElement("[data-product-dialog]", HTMLDialogElement);
  wireDialogDismiss(dialog);

  /** Producto mostrado ahora, para no reconstruir si la ruta no cambia de producto. */
  /** @type {string | null} */
  let shownSlug = null;

  /**
   * Construye el contenido completo de la ficha.
   * @param {Product} product
   * @returns {HTMLElement}
   */
  function buildContent(product) {
    let variant = product.variants[0];
    const soldOut = product.stock <= 0;

    const mediaFrame = el("div", { className: "product-detail__media" }, [createGallery(imagesFor(product, variant), product.name)]);

    const picker = createVariantPicker(product, variant, (next) => {
      variant = next;
      // Si la variante tiene foto propia (otro aroma, otro color), la galería cambia.
      if (next.image !== undefined) {
        mediaFrame.replaceChildren(createGallery(imagesFor(product, next), `${product.name}, ${next.label}`));
      }
    });

    const stepper = createQuantityStepper({
      value: 1,
      min: 1,
      max: Math.max(1, maxQtyFor(product)),
      label: "Cantidad",
      onChange: () => {},
    });

    const addButton = el("button", {
      className: "button button--large",
      text: soldOut ? "Agotado" : "Añadir al carrito",
      attrs: { type: "button", disabled: soldOut },
      on: { click: () => cartCommands.add(product, variant.id, stepper.getValue()) },
    });

    const isFavorite = () => ctx.store.getState().favorites.includes(product.id);
    const favoriteButton = el(
      "button",
      {
        className: "button button--ghost product-detail__fav",
        attrs: { type: "button", "aria-pressed": String(isFavorite()) },
        on: {
          click: () => {
            ctx.actions.toggleFavorite(product.id);
            const nowFavorite = isFavorite();
            favoriteButton.setAttribute("aria-pressed", String(nowFavorite));
            favoriteLabel.textContent = nowFavorite ? "Guardado" : "Guardar";
          },
        },
      },
      [createHeartIcon()],
    );
    const favoriteLabel = el("span", { text: isFavorite() ? "Guardado" : "Guardar" });
    favoriteButton.appendChild(favoriteLabel);

    const now = new Date();
    const shippingNote = el("div", { className: "product-detail__shipping" }, [
      soldOut
        ? null
        : el("p", { className: "delivery" }, [
          el("strong", { text: "Recíbelo en Lima " }),
          formatDeliveryRange(deliveryRange("lima", now)),
          ". Provincias: ",
          formatDeliveryRange(deliveryRange("provincias", now)),
          ".",
        ]),
      el("p", { text: `Envío gratis en pedidos desde ${formatMoney(FREE_SHIPPING_THRESHOLD)}. Cambios y devoluciones en 7 días.` }),
    ]);

    const discount = product.compareAt === undefined ? 0 : discountPercent(product.price, product.compareAt);

    const info = el("div", { className: "product-detail__info" }, [
      createBreadcrumb(ctx, product),
      el("h2", { className: "product-detail__title", text: product.name, attrs: { id: "product-dialog-title" } }),
      createRating(product.rating, product.reviews),
      el("div", { className: "product-detail__price-row" }, [
        createPrice(product, "l"),
        discount > 0 ? el("span", { className: "badge badge--sale mono", text: `Ahorras ${discount} %` }) : null,
      ]),
      createStockNote(product),
      picker,
      el("div", { className: "product-detail__buy" }, [soldOut ? null : stepper.element, addButton, favoriteButton, createShareButton(ctx, product)]),
      el("p", { className: "product-detail__desc", text: product.description }),
      createSpecs(product),
      shippingNote,
    ]);

    const related = ctx.repository.related(product, RELATED_LIMIT);
    const relatedSection = related.length === 0
      ? null
      : el("section", { className: "product-detail__related", attrs: { "aria-labelledby": "related-title" } }, [
        el("h3", { className: "product-detail__related-title", text: "También te puede servir", attrs: { id: "related-title" } }),
        el("ul", { className: "mini-grid" }, related.map(createMiniCard)),
      ]);

    return el("div", { className: "product-detail" }, [
      el("button", {
        className: "icon-button product-detail__close",
        attrs: { type: "button", "aria-label": "Cerrar ficha" },
        dataset: { dialogClose: "" },
        text: "×",
      }),
      mediaFrame,
      info,
      relatedSection,
    ]);
  }

  /**
   * @param {Product} product
   * @returns {void}
   */
  function show(product) {
    if (shownSlug !== product.slug) {
      dialog.replaceChildren(buildContent(product));
      dialog.scrollTop = 0;
      shownSlug = product.slug;
      ctx.actions.markViewed(product.id);
      document.title = `${product.name} | Núa`;
    }
    openDialog(dialog);
  }

  function hide() {
    shownSlug = null;
    document.title = DEFAULT_TITLE;
    closeDialog(dialog);
  }

  // Al cerrar el diálogo (botón, Escape, fondo), se vuelve a la ruta del catálogo.
  dialog.addEventListener("close", () => {
    shownSlug = null;
    document.title = DEFAULT_TITLE;
    ctx.navigator.closeProduct();
  });

  // Relacionados: cambia de ficha sin apilar historial.
  dialog.addEventListener("click", (event) => {
    const target = event.target;
    const link = target instanceof Element ? target.closest("a[data-slug]") : null;
    if (link instanceof HTMLAnchorElement && link.dataset.slug !== undefined) {
      event.preventDefault();
      ctx.navigator.replaceProduct(link.dataset.slug);
    }
  });

  ctx.store.select(
    (state) => state.route,
    (route) => {
      if (route.name !== "product") {
        hide();
        return;
      }

      const product = ctx.repository.bySlug.get(route.slug);
      if (product === undefined) {
        ctx.toast.show("Ese producto ya no está en el catálogo.", { tone: "warning" });
        location.replace(ctx.navigator.catalogHash());
        return;
      }
      show(product);
    },
  );
}
