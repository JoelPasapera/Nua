// @ts-check

/**
 * @file Pedido por variantes en la ficha de producto.
 * Responsabilidad única: una fila por variante (tipo, aroma, presentación…) con
 * su foto, su nombre y su cantidad, para marcar de una pasada cuántas unidades
 * se quieren de cada una.
 *
 * Por qué filas con cantidad y no «elegir una y añadir»: quien compra varios
 * tipos (3 de uno, 6 de otro) tenía que elegir, bajar hasta el botón, añadir y
 * volver a subir, una vez por tipo. Aquí recorre la lista una sola vez; el
 * botón que añade todo lo pone quien usa este componente (la ficha lo deja fijo
 * abajo).
 *
 * El stock es del producto entero, así que lo que se marca en una fila reduce
 * lo que admiten las demás (js/domain/cart.js, `roomForPicks`).
 */

import { roomForPicks, unitsInLine } from "../../domain/cart.js";
import { isVariantAvailable } from "../../domain/availability.js";
import { hasOwnPrices, listPrice, variantCompareAt } from "../../domain/line-price.js";
import { variantPhotos } from "../../domain/product-photos.js";
import { el } from "../../lib/dom.js";
import { formatMoney } from "../../lib/format.js";
import { openPhotoZoom } from "./photo-zoom.js";
import { createProductImage } from "./product-image.js";
import { createQuantityStepper } from "./quantity-stepper.js";

/** @typedef {import("../../types.js").CartLine} CartLine */
/** @typedef {import("../../types.js").Product} Product */
/** @typedef {import("../../types.js").ProductVariant} ProductVariant */
/** @typedef {import("./quantity-stepper.js").Stepper} Stepper */

/**
 * @typedef {Object} VariantOrderOptions
 * @property {Product} product
 * @property {() => readonly CartLine[]} getCart  La lista actual: de ella salen los topes y «En tu lista».
 * @property {number} maxPerLine  Máximo de unidades por línea que fija la tienda.
 * @property {(picks: ReadonlyMap<string, number>) => void} onChange  Cambió alguna cantidad.
 */

/**
 * @typedef {Object} VariantOrder
 * @property {HTMLElement} element
 * @property {() => Map<string, number>} getPicks  Unidades marcadas por variante (solo las que tienen alguna).
 * @property {() => void} clear    Vuelve todas las cantidades a cero (tras añadirlas a la lista).
 * @property {() => void} refresh  La lista cambió: recalcula los topes y lo que ya hay de cada variante.
 * @property {() => void} focus    Lleva el foco a la primera variante que se puede pedir.
 */

/**
 * Lo que una fila necesita recordar para ponerse al día.
 * @typedef {Object} Row
 * @property {ProductVariant} variant
 * @property {HTMLElement} element
 * @property {Stepper | null} stepper   null si la variante está agotada.
 * @property {HTMLElement} inList       Texto «En tu lista: 3».
 */

/**
 * El precio de una variante en su fila. Si el producto está en oferta y la
 * variante entra en ella, su precio anterior va tachado al lado, como en la
 * tarjeta; una variante con precio propio muestra solo el suyo.
 * @param {Product} product
 * @param {ProductVariant} variant
 * @returns {HTMLElement}
 */
function createRowPrice(product, variant) {
  const before = variantCompareAt(product, variant);
  const current = el("span", {
    className: before === undefined ? "variant-order__amount" : "variant-order__amount variant-order__amount--sale",
    text: formatMoney(listPrice(product, variant)),
  });

  if (before === undefined) {
    return el("span", { className: "variant-order__price mono" }, [current]);
  }
  return el("span", { className: "variant-order__price mono" }, [
    current,
    " ",
    el("s", { className: "variant-order__before" }, [
      el("span", { className: "visually-hidden", text: "Antes: " }),
      formatMoney(before),
    ]),
  ]);
}

/**
 * Lo que va delante del nombre: la foto de la variante (que se abre a pantalla
 * completa), su color, o nada.
 * @param {Product} product
 * @param {ProductVariant} variant
 * @param {boolean} productUsesPhotos  Alguna variante tiene foto propia.
 * @returns {HTMLElement | null}
 */
function createLead(product, variant, productUsesPhotos) {
  if (variant.image !== undefined) {
    const photos = variantPhotos(product);
    const index = photos.findIndex((photo) => photo.variantId === variant.id);
    // En el visor, la foto de un tipo agotado lo dice en su rótulo: «Aceite de jojoba · Agotado».
    const soldOutIds = new Set(product.variants.filter((other) => !isVariantAvailable(product, other)).map((other) => other.id));

    return el("button", {
      className: "variant-order__photo",
      attrs: { type: "button", "aria-label": `Ver la foto de ${variant.label}`, title: "Ver la foto" },
      dataset: { photoFrame: "" },
      on: {
        click: () => {
          // En el visor se pueden recorrer las fotos de todas las variantes, cada una con su nombre.
          openPhotoZoom({
            images: photos.map((photo) => photo.src),
            captions: photos.map((photo) => (soldOutIds.has(photo.variantId) ? `${photo.label} · Agotado` : photo.label)),
            index: Math.max(index, 0),
            productName: product.name,
          });
        },
      },
    }, [createProductImage(variant.thumbnail ?? variant.image, { size: 120 })]);
  }

  if (productUsesPhotos) {
    // Una variante sin foto en un producto que sí las usa: la principal, para que las filas midan igual.
    return el("span", { className: "variant-order__photo variant-order__photo--plain", dataset: { photoFrame: "" } }, [
      createProductImage(product.thumbnail, { size: 120 }),
    ]);
  }

  if (variant.color !== undefined) {
    return el("span", { className: "variant-order__swatch", attrs: { "aria-hidden": "true" }, styles: { "--swatch": variant.color } });
  }

  return null;
}

/**
 * @param {VariantOrderOptions} options
 * @returns {VariantOrder}
 */
export function createVariantOrder(options) {
  const { product } = options;
  const kind = product.variantName.toLowerCase();
  const productUsesPhotos = product.variants.some((variant) => variant.image !== undefined);
  const showPrices = hasOwnPrices(product);

  /** @type {Row[]} */
  const rows = [];

  /**
   * Lo marcado ahora mismo, variante por variante.
   * @returns {Map<string, number>}
   */
  function readPicks() {
    /** @type {Map<string, number>} */
    const picks = new Map();
    for (const row of rows) {
      const qty = row.stepper === null ? 0 : row.stepper.getValue();
      if (qty > 0) {
        picks.set(row.variant.id, qty);
      }
    }
    return picks;
  }

  /**
   * Pone cada fila al día: su tope (lo que marca una fila se lo quita a las
   * demás), si tiene algo marcado y cuánto hay ya en la lista.
   */
  function syncRows() {
    const cart = options.getCart();
    const room = roomForPicks(cart, product, readPicks(), options.maxPerLine);

    for (const row of rows) {
      if (row.stepper !== null) {
        row.stepper.setMax(room.get(row.variant.id) ?? 0);
        row.element.dataset.picked = String(row.stepper.getValue() > 0);
      }

      const already = unitsInLine(cart, product.id, row.variant.id);
      row.inList.hidden = already === 0;
      row.inList.textContent = already === 0 ? "" : `En tu lista: ${already}`;
    }
  }

  /** Una cantidad cambió: se reajustan las demás filas y se avisa. */
  function onRowChange() {
    syncRows();
    options.onChange(readPicks());
  }

  for (const variant of product.variants) {
    const available = isVariantAvailable(product, variant);

    const stepper = available
      ? createQuantityStepper({
        value: 0,
        min: 0,
        max: 0,
        label: `Cantidad de ${variant.label}`,
        of: variant.label,
        onChange: onRowChange,
      })
      : null;

    const inList = el("span", { className: "variant-order__in-list", attrs: { hidden: true } });

    const element = el("li", { className: "variant-order__row", dataset: { variantId: variant.id, available: String(available) } }, [
      createLead(product, variant, productUsesPhotos),
      el("div", { className: "variant-order__text" }, [
        el("span", { className: "variant-order__name", text: variant.label }),
        showPrices ? createRowPrice(product, variant) : null,
        inList,
      ]),
      stepper === null
        ? el("span", { className: "variant-order__sold-out", text: "Agotado" })
        : stepper.element,
    ]);

    rows.push({ variant, element, stepper, inList });
  }

  syncRows();

  const element = el("fieldset", { className: "variant-order" }, [
    el("legend", { className: "variant-order__legend", text: `Elige cuántas unidades de cada ${kind}` }),
    el("ul", { className: "variant-order__rows" }, rows.map((row) => row.element)),
  ]);

  return {
    element,
    getPicks: readPicks,
    clear() {
      for (const row of rows) {
        row.stepper?.reset(0);
      }
      syncRows();
      options.onChange(readPicks());
    },
    refresh() {
      // Si la lista ya no deja sitio para lo marcado, las cantidades se recortan: quien escucha debe saberlo.
      syncRows();
      options.onChange(readPicks());
    },
    focus() {
      const first = rows.find((row) => row.stepper !== null);
      first?.stepper?.focus();
    },
  };
}
