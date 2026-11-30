// @ts-check

/**
 * @file Barra de departamentos bajo la cabecera.
 * Responsabilidad única: ofrecer acceso directo a cada departamento (y a las
 * ofertas) y marcar el que está activo.
 *
 * En móvil la barra se desplaza horizontalmente con scroll-snap, sin JavaScript.
 * El servidor ya la trae dibujada (server/store-markup.js); aquí se rehace con
 * el catálogo recién cargado, con los mismos botones (js/domain/storefront.js).
 */

import { el, requireElement } from "../lib/dom.js";
import { departmentNavItems } from "../domain/storefront.js";

/** @typedef {import("../state/context.js").AppContext} AppContext */
/** @typedef {import("../domain/storefront.js").DepartmentNavItem} DepartmentNavItem */

/**
 * @param {AppContext} ctx
 * @returns {void}
 */
export function initDepartmentNav(ctx) {
  const nav = requireElement("[data-department-nav]", HTMLElement);

  /**
   * Aplica el filtro y lleva la vista al catálogo.
   * @param {() => void} change
   */
  function go(change) {
    change();
    if (ctx.store.getState().route.name === "product") {
      ctx.navigator.closeProduct();
    }
    document.querySelector(".catalog")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /**
   * Lo que hace cada botón y cómo se reconoce en el DOM.
   * @param {DepartmentNavItem} entry
   * @returns {{ dataset: Record<string, string>, onClick: () => void }}
   */
  function behaviorOf(entry) {
    if (entry.kind === "all") {
      return {
        dataset: { department: "" },
        onClick: () => {
          ctx.actions.setCategory("");
          ctx.actions.setFlag("onSale", false);
        },
      };
    }
    if (entry.kind === "offers") {
      return {
        dataset: { offers: "" },
        onClick: () => {
          const active = ctx.store.getState().query.onSale;
          ctx.actions.setFlag("onSale", !active);
        },
      };
    }
    const department = entry.department;
    return { dataset: { department }, onClick: () => ctx.actions.setCategory(department) };
  }

  const list = el("ul", { className: "departments__list" }, departmentNavItems(ctx.repository).map((entry) => {
    const { dataset, onClick } = behaviorOf(entry);
    return el("li", {}, [
      el("button", {
        className: "departments__btn",
        text: entry.label,
        attrs: { type: "button", "aria-pressed": "false" },
        dataset,
        on: { click: () => go(onClick) },
      }),
    ]);
  }));
  // Sustituye la barra que dibujó el servidor (si la hay) por la que ya responde a los clics.
  nav.replaceChildren(list);

  // Marca el departamento activo, también cuando se eligió una subcategoría.
  ctx.store.select(
    (state) => ({ category: state.query.category, onSale: state.query.onSale }),
    ({ category, onSale }) => {
      const activeDepartment = category === "" ? "" : ctx.repository.departmentOf(category) ?? "";

      for (const button of list.querySelectorAll("button")) {
        let pressed = false;
        if (button.dataset.offers !== undefined) {
          pressed = onSale;
        } else {
          pressed = button.dataset.department === activeDepartment;
        }
        button.setAttribute("aria-pressed", String(pressed));
      }
    },
    { shallow: true },
  );
}
