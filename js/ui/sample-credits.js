// @ts-check

/**
 * @file Nota del pie sobre las fotos de ejemplo.
 * Responsabilidad única: mostrar, mientras el catálogo conserve algún producto
 * de muestra, la nota que dice que sus fotos son renders de ejemplo. Una
 * tienda que ya solo tiene productos propios no muestra nada.
 */

import { findElement } from "../lib/dom.js";
import { isSampleProduct } from "../domain/sample-catalog.js";

/** @typedef {import("../state/context.js").AppContext} AppContext */

/**
 * @param {AppContext} ctx
 * @returns {void}
 */
export function initSampleCredits(ctx) {
  const note = findElement("[data-sample-credits]", HTMLElement);
  if (note === null) {
    return;
  }
  note.hidden = !ctx.repository.products.some(isSampleProduct);
}
