// @ts-check

/**
 * @file Escaparate «Compra por departamento».
 * Responsabilidad única: mostrar una tarjeta por departamento con sus productos
 * más populares y llevar al catálogo filtrado al pulsarla.
 *
 * Solo se muestra en la portada "limpia" (sin búsqueda ni filtros): cuando la
 * persona ya está filtrando, el escaparate estorbaría.
 */

import { el, requireElement, replaceChildren } from "../lib/dom.js";
import { pluralize } from "../lib/format.js";
import { countActiveFilters } from "../domain/catalog-query.js";
import { createProductImage } from "./components/product-image.js";

/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("../types.js").Category} Category */
/** @typedef {import("../state/context.js").AppContext} AppContext */

/** Productos que forman el collage de cada tarjeta. */
const COLLAGE_SIZE = 3;

/**
 * Productos con stock más populares de un departamento.
 * @param {AppContext} ctx
 * @param {Category} department
 * @returns {{ featured: Product[], total: number }}
 */
function departmentHighlights(ctx, department) {
  const members = ctx.repository.products.filter((product) => ctx.repository.matchesCategory(product, department.id));

  const featured = members
    .filter((product) => product.stock > 0)
    .sort((a, b) => b.rating * Math.log10(b.reviews + 10) - a.rating * Math.log10(a.reviews + 10))
    .slice(0, COLLAGE_SIZE);

  return { featured, total: members.length };
}

/**
 * @param {AppContext} ctx
 * @param {Category} department
 * @returns {HTMLLIElement | null}
 */
function createTile(ctx, department) {
  const { featured, total } = departmentHighlights(ctx, department);
  if (total === 0) {
    return null;
  }

  // Con subcategorías se listan; sin ellas, los productos estrella (el conteo ya va aparte).
  const subcategories = (ctx.repository.childrenOf.get(department.id) ?? []).map((child) => child.name);
  const detail = subcategories.length > 0
    ? subcategories.join(", ")
    : featured.map((product) => product.name).slice(0, 2).join(", ");

  return el("li", {}, [
    el("button", {
      className: "showcase__tile",
      attrs: { type: "button", "aria-label": `${department.name}: ${pluralize(total, "producto", "productos")}` },
      dataset: { department: department.id },
    }, [
      el("span", { className: "showcase__collage", attrs: { "aria-hidden": "true" } },
        featured.map((product) => createProductImage(product.thumbnail, { size: 120 }))),
      el("span", { className: "showcase__name", text: department.name }),
      el("span", { className: "showcase__detail", text: detail }),
      el("span", { className: "showcase__count mono", text: pluralize(total, "producto", "productos") }),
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

  replaceChildren(list, ctx.repository.departments.map((department) => createTile(ctx, department)));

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
