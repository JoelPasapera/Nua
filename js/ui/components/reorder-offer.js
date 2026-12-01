// @ts-check

/**
 * @file «Tu último pedido», con el botón para repetirlo.
 * Responsabilidad única: mostrar qué llevaba el último pedido del cliente y
 * ofrecer añadirlo a la lista con un toque. Lo que hoy ya no se puede llevar
 * se dice, no se esconde (js/domain/reorder.js).
 *
 * Se usa en «Mi lista» cuando está vacía y en la sección del final de la tienda.
 */

import { resolveCart } from "../../domain/cart.js";
import { formatListDate, lineLabel, summarizeList } from "../../domain/order-list.js";
import { el } from "../../lib/dom.js";
import { formatMoney, pluralize } from "../../lib/format.js";

/** @typedef {import("../../domain/reorder.js").ReorderOffer} ReorderOffer */
/** @typedef {import("../../domain/catalog-repository.js").CatalogRepository} CatalogRepository */

/** Productos que se nombran; si hay más, se resumen en «y N más». */
const LINES_SHOWN = 4;

/**
 * Texto del aviso de lo que ya no se puede llevar; "" si se puede todo.
 * @param {ReorderOffer} offer
 * @returns {string}
 */
export function missingNote(offer) {
  if (offer.missingUnits <= 0) {
    return "";
  }
  return offer.missingUnits === 1
    ? "1 unidad de ese pedido ya no está disponible."
    : `${offer.missingUnits} unidades de ese pedido ya no están disponibles.`;
}

/**
 * @typedef {Object} ReorderOfferOptions
 * @property {CatalogRepository} repository
 * @property {() => void} onRepeat      Se pulsó el botón.
 * @property {string} [buttonLabel]     Por defecto, «Repetir mi último pedido».
 * @property {boolean} [showLines]      false para no listar los productos (cuando ya se ven al lado, con foto).
 */

/**
 * @param {ReorderOffer} offer
 * @param {ReorderOfferOptions} options
 * @returns {HTMLElement}
 */
export function createReorderOffer(offer, options) {
  const lines = resolveCart(offer.lines, options.repository);
  const summary = summarizeList(lines);
  const shown = lines.slice(0, LINES_SHOWN);
  const hiddenCount = lines.length - shown.length;
  const note = missingNote(offer);

  const list = options.showLines === false
    ? null
    : el("ul", { className: "reorder__lines" }, [
      ...shown.map((line) => el("li", { text: `${line.qty} × ${lineLabel(line)}` })),
      hiddenCount > 0 ? el("li", { className: "reorder__more", text: `y ${pluralize(hiddenCount, "producto más", "productos más")}` }) : null,
    ]);

  return el("div", { className: "reorder" }, [
    el("p", { className: "reorder__when mono", text: `Lo enviaste el ${formatListDate(new Date(offer.order.sentAt))}` }),
    list,
    el("p", { className: "reorder__total", text: `${pluralize(summary.itemCount, "unidad", "unidades")} · ${formatMoney(summary.total)} a precios de hoy` }),
    el("button", {
      className: "button",
      text: options.buttonLabel ?? "Repetir mi último pedido",
      attrs: { type: "button" },
      dataset: { reorder: "" },
      on: { click: options.onRepeat },
    }),
    note === "" ? null : el("p", { className: "reorder__note", text: note }),
  ]);
}
