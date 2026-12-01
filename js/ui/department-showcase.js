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
import { isUnfiltered } from "../domain/catalog-query.js";
import { showcasePhotoLoading, showcaseTiles } from "../domain/storefront.js";
import { createProductImage } from "./components/product-image.js";

/** @typedef {import("../state/context.js").AppContext} AppContext */
/** @typedef {import("../domain/storefront.js").ShowcaseTile} ShowcaseTile */
/** @typedef {import("../domain/storefront.js").PhotoLoading} PhotoLoading */

/**
 * @param {ShowcaseTile} tile
 * @param {PhotoLoading} photoLoading  Cuándo se piden las fotos de su collage.
 * @returns {HTMLLIElement}
 */
function createTile(tile, photoLoading) {
  return el("li", {}, [
    el("button", {
      className: "showcase__tile",
      attrs: { type: "button", "aria-label": `${tile.name}: ${tile.countLabel}` },
      dataset: { department: tile.id },
    }, [
      el("span", { className: "showcase__collage", attrs: { "aria-hidden": "true" } },
        tile.thumbnails.map((thumbnail) => createProductImage(thumbnail, { size: 120, loading: photoLoading }))),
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

  // Si la página abre filtrada, el escaparate está oculto: sus fotos no se piden hasta que se muestre.
  const visibleAtStart = isUnfiltered(ctx.store.getState().query);
  replaceChildren(list, showcaseTiles(ctx.repository).map((tile, index) => createTile(tile, showcasePhotoLoading(index, visibleAtStart))));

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
    (state) => isUnfiltered(state.query),
    (unfiltered) => {
      section.hidden = !unfiltered;
    },
  );
}
