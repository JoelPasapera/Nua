// @ts-check

/**
 * @file Título de la pestaña y encabezado según lo que se está viendo.
 * Responsabilidad única: mantener document.title, el h1 y la entradilla de
 * acuerdo con la ficha abierta o la categoría elegida, con los mismos textos
 * que genera el servidor (js/domain/seo-text.js). Así el historial, las
 * pestañas y lo que ve Google al ejecutar la página coinciden.
 */

import { findElement } from "../lib/dom.js";
import { HOME_LEAD, HOME_TITLE, categoryLead, categoryTitle, productTitle } from "../domain/seo-text.js";

/** @typedef {import("../state/context.js").AppContext} AppContext */

/**
 * @param {AppContext} ctx
 * @returns {void}
 */
export function initPageMeta(ctx) {
  const heading = findElement("[data-intro-heading]", HTMLElement);
  const lead = findElement("[data-intro-lead]", HTMLElement);
  const template = findElement("template[data-intro-default]", HTMLTemplateElement);
  const { repository } = ctx;

  /** Vuelve al encabezado de la portada (guardado en un <template> de index.html). */
  function restoreHomeHeading() {
    if (heading === null || template === null || heading.dataset.home === "true") {
      return;
    }
    const defaultHeading = template.content.querySelector("[data-default-heading]");
    if (defaultHeading !== null) {
      heading.replaceChildren(...[...defaultHeading.childNodes].map((node) => node.cloneNode(true)));
    }
    if (lead !== null) {
      lead.textContent = HOME_LEAD;
    }
    heading.dataset.home = "true";
  }

  /**
   * Encabezado de una categoría.
   * @param {string} categoryId
   */
  function showCategoryHeading(categoryId) {
    const category = repository.categoriesById.get(categoryId);
    if (category === undefined || heading === null) {
      return;
    }
    const products = repository.products.filter((product) => repository.matchesCategory(product, categoryId));
    const children = (repository.childrenOf.get(categoryId) ?? []).map((child) => child.name);
    heading.textContent = category.name;
    heading.dataset.home = "false";
    if (lead !== null) {
      lead.textContent = categoryLead({
        name: category.name,
        count: products.length,
        children,
        minPrice: products.length === 0 ? null : Math.min(...products.map((product) => product.price)),
      });
    }
  }

  ctx.store.select(
    (state) => ({ route: state.route, category: state.query.category }),
    ({ route, category }) => {
      if (route.name === "product") {
        const product = repository.bySlug.get(route.slug);
        if (product !== undefined) {
          document.title = productTitle(product.name, product.price);
          return;
        }
      }
      if (category !== "" && repository.categoriesById.has(category)) {
        const name = repository.categoriesById.get(category)?.name ?? "";
        document.title = categoryTitle(name);
        showCategoryHeading(category);
        return;
      }
      document.title = HOME_TITLE;
      restoreHomeHeading();
    },
    { shallow: true },
  );
}
