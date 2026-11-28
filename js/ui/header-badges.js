// @ts-check

/**
 * @file Contadores de la cabecera (carrito y favoritos).
 * Responsabilidad única: mostrar cuántas unidades hay en el carrito y cuántos
 * favoritos, y alternar el filtro "solo favoritos".
 */

import { findElement } from "../lib/dom.js";
import { countItems } from "../domain/cart.js";

/**
 * Muestra u oculta un contador según su valor.
 * @param {HTMLElement | null} badge
 * @param {number} value
 * @returns {void}
 */
function renderBadge(badge, value) {
  if (badge === null) {
    return;
  }
  badge.textContent = value > 99 ? "99+" : String(value);
  badge.hidden = value === 0;
}

/**
 * @param {import("../state/context.js").AppContext} ctx
 * @returns {void}
 */
export function initHeaderBadges(ctx) {
  const cartBadge = findElement("[data-cart-count]", HTMLElement);
  const cartButton = findElement("[data-cart-open]", HTMLButtonElement);
  const favoritesBadge = findElement("[data-favorites-count]", HTMLElement);
  const favoritesButton = findElement("[data-favorites-toggle]", HTMLButtonElement);

  ctx.store.select(
    (state) => countItems(state.cart),
    (count, previous) => {
      renderBadge(cartBadge, count);
      cartButton?.setAttribute("aria-label", count === 0 ? "Abrir mi lista, vacía" : `Abrir mi lista, ${count} unidades`);

      // Un pequeño "latido" cuando crece, para que se note que se añadió algo.
      if (cartBadge !== null && previous !== undefined && count > previous) {
        cartBadge.dataset.bump = "false";
        void cartBadge.offsetWidth; // reinicia la animación CSS
        cartBadge.dataset.bump = "true";
      }
    },
  );

  ctx.store.select(
    (state) => state.favorites.length,
    (count) => renderBadge(favoritesBadge, count),
  );

  ctx.store.select(
    (state) => state.query.favoritesOnly,
    (active) => favoritesButton?.setAttribute("aria-pressed", String(active)),
  );

  favoritesButton?.addEventListener("click", () => {
    const state = ctx.store.getState();
    const next = !state.query.favoritesOnly;

    if (next && state.favorites.length === 0) {
      ctx.toast.show("Aún no tienes favoritos. Pulsa el corazón de un producto para guardarlo.");
      return;
    }

    ctx.actions.setFlag("favoritesOnly", next);
    if (state.route.name === "product") {
      ctx.navigator.closeProduct();
    }
  });
}
