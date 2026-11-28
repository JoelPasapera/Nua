// @ts-check

/**
 * @file Barra de departamentos bajo la cabecera.
 * Responsabilidad única: ofrecer acceso directo a cada departamento (y a las
 * ofertas) y marcar el que está activo.
 *
 * En móvil la barra se desplaza horizontalmente con scroll-snap, sin JavaScript.
 */

import { el, requireElement, replaceChildren } from "../lib/dom.js";

/** @typedef {import("../state/context.js").AppContext} AppContext */

/**
 * @param {AppContext} ctx
 * @returns {void}
 */
export function initDepartmentNav(ctx) {
  const nav = requireElement("[data-department-nav]", HTMLElement);
  const list = el("ul", { className: "departments__list" });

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
   * @param {string} label
   * @param {Record<string, string>} dataset
   * @param {() => void} onClick
   * @returns {HTMLLIElement}
   */
  function item(label, dataset, onClick) {
    return el("li", {}, [
      el("button", {
        className: "departments__btn",
        text: label,
        attrs: { type: "button", "aria-pressed": "false" },
        dataset,
        on: { click: () => go(onClick) },
      }),
    ]);
  }

  replaceChildren(list, [
    item("Todo", { department: "" }, () => {
      ctx.actions.setCategory("");
      ctx.actions.setFlag("onSale", false);
    }),
    ...ctx.repository.departments.map((department) =>
      item(department.name, { department: department.id }, () => ctx.actions.setCategory(department.id)),
    ),
    item("Ofertas", { offers: "" }, () => {
      const active = ctx.store.getState().query.onSale;
      ctx.actions.setFlag("onSale", !active);
    }),
  ]);
  nav.appendChild(list);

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
