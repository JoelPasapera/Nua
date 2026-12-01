// @ts-check

/**
 * @file Productos vistos recientemente.
 * Responsabilidad única: mostrar los últimos productos cuya ficha se abrió.
 */

import { requireElement, replaceChildren } from "../lib/dom.js";
import { createMiniCard } from "./components/product-card.js";

/** @typedef {import("../types.js").Product} Product */

/**
 * @param {import("../state/context.js").AppContext} ctx
 * @returns {void}
 */
export function initRecentList(ctx) {
  const section = requireElement("[data-recent]", HTMLElement);
  const list = requireElement("[data-recent-list]", HTMLUListElement);

  ctx.store.select(
    (state) => state.recent,
    (recent) => {
      const products = recent
        .map((id) => ctx.repository.byId.get(id))
        .filter(/** @returns {product is Product} */ (product) => product !== undefined);

      replaceChildren(list, products.map((product) => createMiniCard(product)));
      section.hidden = products.length === 0;
    },
  );
}
