// @ts-check

/**
 * @file Sección «Tu último pedido», al final de la tienda.
 * Responsabilidad única: recordar a quien ya compró qué llevó la última vez,
 * con sus fotos, y dejarle añadirlo todo a su lista con un toque.
 *
 * Solo aparece si este navegador ya envió algún pedido, si hoy queda algo de
 * él por llevar y si la lista no lo tiene ya. La misma oferta sale en «Mi
 * lista» cuando está vacía (js/ui/cart-drawer.js).
 */

import { alreadyInList, latestReorderOffer } from "../domain/reorder.js";
import { el, findElement, replaceChildren } from "../lib/dom.js";
import { createMiniCard } from "./components/product-card.js";
import { createReorderOffer, missingNote } from "./components/reorder-offer.js";

/** @typedef {import("../state/context.js").AppContext} AppContext */
/** @typedef {import("../domain/reorder.js").ReorderOffer} ReorderOffer */

/** Fotos que se enseñan; un pedido más largo se resume con las primeras. */
const PRODUCTS_SHOWN = 6;

/**
 * Añade a la lista lo que se puede repetir del pedido y lo cuenta.
 * @param {AppContext} ctx
 * @param {ReorderOffer} offer
 * @returns {void}
 */
export function repeatOrder(ctx, offer) {
  ctx.actions.restoreCart(offer.lines);
  const note = missingNote(offer);
  ctx.toast.show(`Añadimos tu último pedido a tu lista. Revisa las cantidades y envíalo.${note === "" ? "" : ` ${note}`}`, { tone: "success", durationMs: 7000 });
}

/**
 * @param {AppContext} ctx
 * @param {() => void} openCart  Abre «Mi lista», para revisar y enviar lo que se acaba de añadir.
 * @returns {void}
 */
export function initReorderSection(ctx, openCart) {
  const section = findElement("[data-reorder]", HTMLElement);
  const body = findElement("[data-reorder-body]", HTMLElement);
  if (section === null || body === null) {
    return;
  }

  ctx.store.select(
    (state) => ({ pastOrders: state.pastOrders, cart: state.cart }),
    ({ pastOrders, cart }) => {
      const offer = latestReorderOffer(pastOrders, ctx.repository, ctx.settings.limits.maxPerLine);
      const worthOffering = offer !== null && !alreadyInList(cart, offer.lines);
      section.hidden = !worthOffering;
      if (offer === null || !worthOffering) {
        replaceChildren(body, []);
        return;
      }

      replaceChildren(body, [
        el("ul", { className: "mini-grid" }, offer.products.slice(0, PRODUCTS_SHOWN).map((product) => createMiniCard(product))),
        createReorderOffer(offer, {
          repository: ctx.repository,
          showLines: false,
          buttonLabel: "Repetir este pedido",
          onRepeat: () => {
            repeatOrder(ctx, offer);
            openCart();
          },
        }),
      ]);
    },
    { shallow: true },
  );
}
