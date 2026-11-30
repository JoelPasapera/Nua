// @ts-check

/**
 * @file Escaparate «Compra por categoría».
 * Responsabilidad única: mostrar una tarjeta por departamento con sus productos
 * más populares y llevar al catálogo filtrado al pulsarla.
 *
 * Solo se muestra en la portada "limpia" (sin búsqueda ni filtros): cuando la
 * persona ya está filtrando, el escaparate estorbaría.
 * El servidor ya lo trae dibujado (server/store-markup.js); aquí se rehace con
 * el catálogo recién cargado, con el mismo contenido (js/domain/storefront.js).
 */

import { el, requireElement, replaceChildren } from "../lib/dom.js";
import { countActiveFilters } from "../domain/catalog-query.js";
import { showcaseTiles } from "../domain/storefront.js";
import { createProductImage } from "./components/product-image.js";

/** @typedef {import("../state/context.js").AppContext} AppContext */
/** @typedef {import("../domain/storefront.js").ShowcaseTile} ShowcaseTile */

/**
 * @param {ShowcaseTile} tile
 * @returns {HTMLLIElement}
 */
function createTile(tile) {
  return el("li", {}, [
    el("button", {
      className: "showcase__tile",
      attrs: { type: "button", "aria-label": `${tile.name}: ${tile.countLabel}` },
      dataset: { department: tile.id },
    }, [
      el("span", { className: "showcase__collage", attrs: { "aria-hidden": "true" } },
        tile.thumbnails.map((thumbnail) => createProductImage(thumbnail, { size: 120 }))),
      el("span", { className: "showcase__name", text: tile.name }),
      tile.detail === "" ? null : el("span", { className: "showcase__detail", text: tile.detail }),
      el("span", { className: "showcase__count mono", text: tile.countLabel }),
    ]),
  ]);
}

/**
 * @param {AppContext} ctx
 * @returns {void}
 */
export function initDepartmentShowcase(ctx) {
  const section = requireElement("[data-showcase]", HTMLElement);
  const list = requireElement("[data-showcase-list]", HTMLUListElement);

  replaceChildren(list, showcaseTiles(ctx.repository).map(createTile));

  list.addEventListener("click", (event) => {
    const target = event.target;
    const tile = target instanceof Element ? target.closest("[data-department]") : null;
    if (!(tile instanceof HTMLElement)) {
      return;
    }
    ctx.actions.setCategory(tile.dataset.department ?? "");
    document.querySelector(".catalog")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  ctx.store.select(
    (state) => state.query.text.trim() === "" && countActiveFilters(state.query) === 0,
    (isPristine) => {
      section.hidden = !isPristine;
    },
  );
}
