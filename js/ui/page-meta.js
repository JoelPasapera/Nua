// @ts-check

/**
 * @file Título de la pestaña y encabezado según lo que se está viendo.
 * Responsabilidad única: mantener document.title, el h1 y la entradilla de
 * acuerdo con la ficha abierta, la categoría elegida o la marca por la que se
 * filtra, con los mismos textos que genera el servidor (js/domain/seo-text.js).
 * Así el historial, las pestañas y lo que ve Google al ejecutar la página coinciden.
 *
 * En la portada, el titular y la presentación son los que la tienda escribió
 * en sus datos (data/tienda.json → home); el servidor los pinta igual
 * (server/store-markup.js → homeHeadingHtml).
 */

import { brandSummary, singleBrandKey } from "../domain/brand-lines.js";
import { shownPrice } from "../domain/line-price.js";
import { el, findElement } from "../lib/dom.js";
import { SCRIBBLE_PATH, SCRIBBLE_VIEWBOX } from "../lib/icons.js";
import { categoryLead, categoryTitle, homeTitle, productTitle } from "../domain/seo-text.js";

/** @typedef {import("../state/context.js").AppContext} AppContext */

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/**
 * La frase final del titular, con su subrayado a mano.
 * @param {string} text
 * @returns {HTMLElement}
 */
function createScribble(text) {
  const stroke = document.createElementNS(SVG_NAMESPACE, "svg");
  stroke.setAttribute("viewBox", SCRIBBLE_VIEWBOX);
  stroke.setAttribute("preserveAspectRatio", "none");
  stroke.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG_NAMESPACE, "path");
  path.setAttribute("d", SCRIBBLE_PATH);
  stroke.appendChild(path);
  return el("span", { className: "intro__scribble" }, [text, stroke]);
}

/**
 * @param {AppContext} ctx
 * @returns {void}
 */
export function initPageMeta(ctx) {
  const heading = findElement("[data-intro-heading]", HTMLElement);
  const lead = findElement("[data-intro-lead]", HTMLElement);
  const { repository } = ctx;
  const home = ctx.settings.home;

  /** Pone el titular y la presentación de la portada, con el texto de los datos de la tienda. */
  function showHomeHeading() {
    if (heading === null || heading.dataset.home === "true") {
      return;
    }
    if (home.highlight === "") {
      heading.replaceChildren(home.heading);
    } else {
      // El comienzo, un espacio y la frase subrayada: lo mismo que escribe el servidor.
      heading.replaceChildren(`${home.heading} `, createScribble(home.highlight));
    }
    if (lead !== null) {
      lead.textContent = home.lead;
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
        minPrice: products.length === 0 ? null : Math.min(...products.map((product) => shownPrice(product).cents)),
      });
    }
  }

  /**
   * Encabezado de una marca: su nombre y, como en una categoría, cuántos
   * productos tiene, en qué líneas y desde qué precio.
   * @param {import("../domain/brand-lines.js").BrandSummary} summary
   */
  function showBrandHeading(summary) {
    if (heading === null) {
      return;
    }
    heading.textContent = summary.name;
    heading.dataset.home = "false";
    if (lead !== null) {
      lead.textContent = categoryLead({
        name: summary.name,
        count: summary.count,
        children: summary.lineNames,
        minPrice: summary.minPrice,
      });
    }
  }

  ctx.store.select(
    (state) => ({ route: state.route, category: state.query.category, brands: state.query.brands }),
    ({ route, category, brands }) => {
      if (route.name === "product") {
        const product = repository.bySlug.get(route.slug);
        if (product !== undefined) {
          document.title = productTitle(product);
          return;
        }
      }
      if (category !== "" && repository.categoriesById.has(category)) {
        const name = repository.categoriesById.get(category)?.name ?? "";
        document.title = categoryTitle(name);
        showCategoryHeading(category);
        return;
      }
      // Sin categoría y filtrando por una sola marca: la página es «la de esa marca».
      const brandKey = singleBrandKey(brands);
      const summary = brandKey === null ? null : brandSummary(brandKey, repository);
      if (summary !== null) {
        document.title = categoryTitle(summary.name);
        showBrandHeading(summary);
        return;
      }
      document.title = homeTitle(home);
      showHomeHeading();
    },
    { shallow: true },
  );
}
