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
import { visibleDepartments } from "../domain/storefront.js";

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
  // Solo los departamentos con productos: la página de uno vacío no existe (el servidor lleva a la portada).
  nav.replaceChildren(...visibleDepartments(ctx.repository).map((department) =>
    el("a", { text: department.name, attrs: { href: categoryPagePath(department.id) } })));
}
