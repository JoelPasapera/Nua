// @ts-check

/**
 * @file Precio con precio anterior tachado.
 * Responsabilidad única: mostrar el precio de un producto y su rebaja. Si sus
 * variantes cuestan distinto, muestra el más bajo con «Desde» delante.
 * El servidor pinta lo mismo en server/store-markup.js.
 */

import { shownPrice } from "../../domain/line-price.js";
import { el } from "../../lib/dom.js";
import { formatMoney } from "../../lib/format.js";

/**
 * @param {import("../../types.js").Product} product
 * @param {"s" | "l"} [size]
 * @returns {HTMLElement}
 */
export function createPrice(product, size = "s") {
  const shown = shownPrice(product);
  const hasDiscount = shown.compareAt !== undefined;

  return el("p", { className: `price price--${size}` }, [
    shown.isFrom ? el("span", { className: "price__from", text: "Desde " }) : null,
    el("span", {
      className: hasDiscount ? "price__current price__current--sale" : "price__current",
      text: formatMoney(shown.cents),
    }),
    shown.compareAt !== undefined
      ? el("s", { className: "price__before" }, [
        el("span", { className: "visually-hidden", text: "Antes: " }),
        formatMoney(shown.compareAt),
      ])
      : null,
  ]);
}
