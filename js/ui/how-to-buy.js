// @ts-check

/**
 * @file Bloque «Cómo comprar», al final de la tienda.
 * Responsabilidad única: explicar en tres pasos cómo se pide y, si la tienda
 * los escribió en el panel, dónde y cuándo entrega y cómo se paga.
 *
 * El servidor ya lo trae dibujado (server/store-markup.js, howToBuyHtml);
 * aquí se rehace, idéntico, con los datos de la tienda recién cargados: así
 * también aparece cuando la página se sirvió sin pasar por el servidor.
 */

import { purchaseDetails, purchaseSteps } from "../domain/purchase-info.js";
import { el, findElement, replaceChildren } from "../lib/dom.js";
import { createPurchaseNotes } from "./components/purchase-notes.js";

/** @typedef {import("../state/context.js").AppContext} AppContext */
/** @typedef {import("../data/store-settings.js").StoreSettings} StoreSettings */

/**
 * Las dos partes del bloque: los pasos y, si hay datos, las entregas y pagos.
 * @param {StoreSettings} settings
 * @returns {Array<HTMLElement | null>}
 */
function createHowToBuy(settings) {
  const steps = el("div", { className: "how-to-buy__steps-block" }, [
    el("h2", { className: "how-to-buy__title", text: "Cómo comprar", attrs: { id: "how-to-buy-title" } }),
    el("ol", { className: "how-to-buy__steps" }, purchaseSteps(settings).map((step) =>
      el("li", { className: "how-to-buy__step" }, [
        el("strong", { className: "how-to-buy__step-title", text: step.title }),
        el("span", { className: "how-to-buy__step-text", text: step.text }),
      ]))),
  ]);

  const notes = createPurchaseNotes(purchaseDetails(settings.purchase));
  const details = notes === null
    ? null
    : el("div", { className: "how-to-buy__details" }, [
      el("h3", { className: "how-to-buy__title", text: "Entregas y pagos" }),
      notes,
    ]);

  return [steps, details];
}

/**
 * @param {AppContext} ctx
 * @returns {void}
 */
export function initHowToBuy(ctx) {
  const content = findElement("[data-how-to-buy-content]", HTMLElement);
  if (content === null) {
    return;
  }
  replaceChildren(content, createHowToBuy(ctx.settings));
}
