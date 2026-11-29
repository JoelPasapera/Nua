// @ts-check

/**
 * @file Enlaces del pie a cada departamento.
 * Responsabilidad única: listar los departamentos del catálogo con enlaces a
 * sus páginas (/c/<id>). Sirven para navegar y para que Google descubra las
 * categorías (el servidor ya los trae dibujados; aquí se rehacen con el
 * catálogo cargado, por si cambió).
 */

import { el, findElement } from "../lib/dom.js";
import { categoryPagePath } from "../core/router.js";

/** @typedef {import("../state/context.js").AppContext} AppContext */

/**
 * @param {AppContext} ctx
 * @returns {void}
 */
export function initFooterCategories(ctx) {
  const nav = findElement("[data-footer-categories]", HTMLElement);
  if (nav === null) {
    return;
  }
  nav.replaceChildren(...ctx.repository.departments.map((department) =>
    el("a", { text: department.name, attrs: { href: categoryPagePath(department.id) } })));
}
