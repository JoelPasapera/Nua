// @ts-check

/**
 * @file Datos de compra en una lista de «dato: valor».
 * Responsabilidad única: dibujar los datos que la tienda escribió sobre
 * entregas y pagos (js/domain/purchase-info.js) como una lista de definiciones.
 *
 * La usan el bloque «Cómo comprar» del pie, «Mi lista» y la ficha de producto.
 * El servidor escribe lo mismo en server/store-markup.js (purchaseNotesHtml).
 */

import { el } from "../../lib/dom.js";

/** @typedef {import("../../domain/purchase-info.js").PurchaseDetail} PurchaseDetail */

/**
 * @param {readonly PurchaseDetail[]} details
 * @param {{ compact?: boolean }} [options]  compact: versión pequeña, para «Mi lista» y la ficha.
 * @returns {HTMLDListElement | null} null si no hay ningún dato que mostrar.
 */
export function createPurchaseNotes(details, options = {}) {
  if (details.length === 0) {
    return null;
  }
  const className = options.compact === true ? "purchase-notes purchase-notes--compact" : "purchase-notes";
  return el("dl", { className }, details.map((detail) =>
    el("div", { className: "purchase-notes__row" }, [
      el("dt", { className: "purchase-notes__label mono", text: detail.label }),
      el("dd", { className: "purchase-notes__text", text: detail.text }),
    ])));
}
