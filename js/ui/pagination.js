// @ts-check

/**
 * @file Paginación del catálogo.
 * Responsabilidad única: mostrar las páginas disponibles y cambiar de página.
 * Con muchas páginas muestra la primera, la última y las vecinas de la actual,
 * con puntos suspensivos entre medias: 1 … 4 5 6 … 12.
 */

import { el, requireElement, replaceChildren } from "../lib/dom.js";

/** @typedef {number | "gap"} PageItem */

/** Páginas vecinas a cada lado de la actual. */
const SIBLINGS = 1;

/**
 * @param {number} current
 * @param {number} total
 * @returns {PageItem[]}
 */
export function pageItems(current, total) {
  /** @type {PageItem[]} */
  const items = [];

  for (let page = 1; page <= total; page += 1) {
    const isEdge = page === 1 || page === total;
    const isNear = Math.abs(page - current) <= SIBLINGS;

    if (isEdge || isNear) {
      items.push(page);
    } else if (items[items.length - 1] !== "gap") {
      items.push("gap");
    }
  }

  return items;
}

/**
 * @param {import("../state/context.js").AppContext} ctx
 * @returns {void}
 */
export function initPagination(ctx) {
  const nav = requireElement("[data-pagination]", HTMLElement);

  /**
   * @param {number} page
   * @returns {void}
   */
  function goTo(page) {
    ctx.actions.setPage(page);
    // Lleva la vista al inicio del catálogo, como al pasar la página de un libro.
    document.querySelector(".catalog")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  ctx.store.select(
    (state) => ctx.selectors.catalogResult(state),
    (result) => {
      const { page, pageCount } = result;

      if (pageCount <= 1) {
        replaceChildren(nav, []);
        nav.hidden = true;
        return;
      }

      nav.hidden = false;

      const previous = el("button", {
        className: "pagination__btn",
        text: "‹ Anterior",
        attrs: { type: "button", disabled: page <= 1 },
        on: { click: () => goTo(page - 1) },
      });

      const next = el("button", {
        className: "pagination__btn",
        text: "Siguiente ›",
        attrs: { type: "button", disabled: page >= pageCount },
        on: { click: () => goTo(page + 1) },
      });

      const numbers = pageItems(page, pageCount).map((item) => {
        if (item === "gap") {
          return el("span", { className: "pagination__gap", text: "…", attrs: { "aria-hidden": "true" } });
        }
        const isCurrent = item === page;
        return el("button", {
          className: "pagination__btn pagination__btn--number mono",
          text: String(item),
          attrs: {
            type: "button",
            "aria-label": `Página ${item}`,
            "aria-current": isCurrent ? "page" : false,
          },
          on: { click: () => goTo(item) },
        });
      });

      replaceChildren(nav, [previous, ...numbers, next]);
    },
  );
}
