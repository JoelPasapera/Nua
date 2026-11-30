// @ts-check

/**
 * @file Barra del catálogo: conteo, orden, vista y filtros activos.
 * Responsabilidad única: mostrar el estado de la consulta y ofrecer los controles
 * de orden y vista, más las fichas para quitar cada filtro.
 */

import { el, findElement, requireElement, replaceChildren } from "../lib/dom.js";
import { formatMoney, pluralize } from "../lib/format.js";
import { isSortKey } from "../domain/catalog-query.js";

/** @typedef {import("../types.js").CatalogQuery} CatalogQuery */
/** @typedef {import("../state/context.js").AppContext} AppContext */

/**
 * Una ficha de filtro activo: su texto y cómo quitarlo.
 * @typedef {Object} Chip
 * @property {string} label
 * @property {() => void} remove
 */

/**
 * @param {CatalogQuery} query
 * @param {AppContext} ctx
 * @returns {Chip[]}
 */
function chipsFor(query, ctx) {
  const { actions, repository } = ctx;
  /** @type {Chip[]} */
  const chips = [];

  if (query.text.trim() !== "") {
    chips.push({ label: `«${query.text.trim()}»`, remove: () => actions.setText("") });
  }
  if (query.category !== "") {
    const name = repository.categoryPath(query.category).join(" › ");
    chips.push({ label: name, remove: () => actions.setCategory("") });
  }
  for (const brand of query.brands) {
    chips.push({ label: brand, remove: () => actions.toggleBrand(brand) });
  }
  if (query.priceMin !== null || query.priceMax !== null) {
    const from = query.priceMin === null ? "" : `desde ${formatMoney(query.priceMin)}`;
    const to = query.priceMax === null ? "" : `hasta ${formatMoney(query.priceMax)}`;
    chips.push({ label: [from, to].filter(Boolean).join(" "), remove: () => actions.setPriceRange(null, null) });
  }
  if (query.minRating > 0) {
    chips.push({ label: `${query.minRating}★ o más`, remove: () => actions.setMinRating(0) });
  }
  if (query.inStock) {
    chips.push({ label: "Con stock", remove: () => actions.setFlag("inStock", false) });
  }
  if (query.onSale) {
    chips.push({ label: "En rebaja", remove: () => actions.setFlag("onSale", false) });
  }
  if (query.favoritesOnly) {
    chips.push({ label: "Mis favoritos", remove: () => actions.setFlag("favoritesOnly", false) });
  }

  return chips;
}

/**
 * @param {AppContext} ctx
 * @returns {void}
 */
export function initCatalogToolbar(ctx) {
  const count = requireElement("[data-result-count]", HTMLElement);
  const sortSelect = requireElement("[data-sort-select]", HTMLSelectElement);
  const chipList = requireElement("[data-active-chips]", HTMLUListElement);
  const viewButtons = [...document.querySelectorAll("[data-view]")].filter(
    /** @returns {button is HTMLButtonElement} */ (button) => button instanceof HTMLButtonElement,
  );
  const grid = findElement("[data-product-grid]", HTMLElement);

  // «Mejor valorados» solo tiene sentido si hay reseñas: sin ninguna, todos empatan.
  if (!ctx.repository.hasReviews) {
    sortSelect.querySelector('option[value="rating"]')?.remove();
    if (ctx.store.getState().query.sort === "rating") {
      ctx.actions.setSort("relevance");
    }
  }

  sortSelect.addEventListener("change", () => {
    if (isSortKey(sortSelect.value)) {
      ctx.actions.setSort(sortSelect.value);
    }
  });

  for (const button of viewButtons) {
    button.addEventListener("click", () => {
      const view = button.dataset.view;
      if (view === "grid" || view === "list") {
        ctx.actions.setView(view);
      }
    });
  }

  ctx.store.select(
    (state) => state.view,
    (view) => {
      for (const button of viewButtons) {
        button.setAttribute("aria-pressed", String(button.dataset.view === view));
      }
      if (grid !== null) {
        grid.dataset.view = view;
      }
    },
  );

  ctx.store.select(
    (state) => state.query,
    (query) => {
      sortSelect.value = query.sort;

      const chips = chipsFor(query, ctx);
      replaceChildren(
        chipList,
        chips.map((chip) =>
          el("li", {}, [
            el("button", {
              className: "chip",
              attrs: { type: "button", "aria-label": `Quitar filtro: ${chip.label}` },
              on: { click: chip.remove },
            }, [chip.label, el("span", { className: "chip__x", text: "×", attrs: { "aria-hidden": "true" } })]),
          ]),
        ),
      );
      chipList.hidden = chips.length === 0;
    },
  );

  ctx.store.select(
    (state) => ctx.selectors.catalogResult(state),
    (result) => {
      count.textContent = pluralize(result.total, "producto", "productos");
    },
  );
}
