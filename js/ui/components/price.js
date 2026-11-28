// @ts-check

/**
 * @file Precio con precio anterior tachado.
 * Responsabilidad única: mostrar el precio de un producto y su rebaja.
 */

import { el } from "../../lib/dom.js";
import { formatMoney } from "../../lib/format.js";

/**
 * @param {import("../../types.js").Product} product
 * @param {"s" | "l"} [size]
 * @returns {HTMLElement}
 */
export function createPrice(product, size = "s") {
  const hasDiscount = product.compareAt !== undefined && product.compareAt > product.price;

  return el("p", { className: `price price--${size}` }, [
    el("span", {
      className: hasDiscount ? "price__current price__current--sale" : "price__current",
      text: formatMoney(product.price),
    }),
    hasDiscount && product.compareAt !== undefined
      ? el("s", { className: "price__before" }, [
        el("span", { className: "visually-hidden", text: "Antes: " }),
        formatMoney(product.compareAt),
      ])
      : null,
  ]);
}
