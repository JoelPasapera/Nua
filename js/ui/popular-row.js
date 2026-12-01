// @ts-check

/**
 * @file Fila «Lo más pedido», encima del escaparate.
 * Responsabilidad única: enseñar los productos que más se llevan según los
 * pedidos reales de la tienda.
 *
 * La lista la calcula el panel con los pedidos pagados o entregados y viaja
 * en el catálogo (js/admin/stats/popular-products.js). Si aún no hay datos
 * suficientes, la fila no existe: no se rellena con nada inventado.
 * El servidor ya la trae dibujada (server/store-markup.js, popularHtml); aquí
 * se rehace, idéntica, con el catálogo recién cargado. Se oculta junto con el
 * escaparate cuando el cliente busca o filtra, porque vive dentro de él.
 */

import { isUnfiltered } from "../domain/catalog-query.js";
import { popularPhotoLoading, popularRow } from "../domain/storefront.js";
import { findElement, replaceChildren } from "../lib/dom.js";
import { createMiniCard } from "./components/product-card.js";

/** @typedef {import("../state/context.js").AppContext} AppContext */

/**
 * @param {AppContext} ctx
 * @returns {void}
 */
export function initPopularRow(ctx) {
  const block = findElement("[data-popular]", HTMLElement);
  const list = findElement("[data-popular-list]", HTMLUListElement);
  if (block === null || list === null) {
    return;
  }

  const products = popularRow(ctx.repository);
  // Si la página abre filtrada, la fila está oculta con el escaparate: sus fotos no se piden todavía.
  const visibleAtStart = isUnfiltered(ctx.store.getState().query);
  replaceChildren(list, products.map((product, index) => createMiniCard(product, { photoLoading: popularPhotoLoading(index, visibleAtStart) })));
  block.hidden = products.length === 0;
}
