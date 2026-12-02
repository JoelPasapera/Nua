// @ts-check

/**
 * @file Rejilla de productos.
 * Responsabilidad única: pintar la página actual del catálogo, el estado vacío y
 * atender los botones de cada tarjeta (añadir, favorito) por delegación: un único
 * escuchador en la lista en lugar de uno por tarjeta.
 */

import { isUnfiltered } from "../domain/catalog-query.js";
import { cardPhotoLoading } from "../domain/storefront.js";
import { requireElement } from "../lib/dom.js";
import { createProductCard } from "./components/product-card.js";
import { createProductImage } from "./components/product-image.js";

/** @typedef {import("../state/context.js").AppContext} AppContext */
/** @typedef {import("./cart-commands.js").CartCommands} CartCommands */

/**
 * @param {AppContext} ctx
 * @param {CartCommands} cartCommands
 * @returns {void}
 */
export function initProductGrid(ctx, cartCommands) {
  const grid = requireElement("[data-product-grid]", HTMLUListElement);
  const emptyState = requireElement("[data-empty-state]", HTMLElement);

  /** Repinta solo cuando cambia algo que se ve en las tarjetas. */
  ctx.store.select(
    (state) => ({
      result: ctx.selectors.catalogResult(state),
      favorites: state.favorites,
      // Sin buscar ni filtrar, encima de las tarjetas está el escaparate (department-showcase.js).
      showcaseVisible: isUnfiltered(state.query),
    }),
    ({ result, favorites, showcaseVisible }) => {
      const favoriteSet = new Set(favorites);

      const cards = result.items.map((product, index) =>
        createProductCard(product, {
          isFavorite: favoriteSet.has(product.id),
          categoryName: ctx.repository.categoriesById.get(product.category)?.name ?? "",
          // Solo las que abren la página piden su foto de inmediato; el resto, al acercarse.
          photoLoading: cardPhotoLoading(index, showcaseVisible),
        }),
      );

      grid.replaceChildren(...cards);
      grid.setAttribute("aria-busy", "false");
      emptyState.hidden = result.total > 0;
    },
    { shallow: true },
  );

  // Segunda foto al pasar el cursor: se crea la primera vez que el puntero entra
  // en la tarjeta, así quien no usa ratón (o no pasa por encima) no la descarga.
  grid.addEventListener("pointerover", (event) => {
    if (event.pointerType !== "mouse") {
      return;
    }
    // El enlace del título cubre toda la tarjeta (::after), así que se busca la
    // imagen desde la tarjeta y no desde el elemento bajo el cursor.
    const target = event.target;
    const card = target instanceof Element ? target.closest(".product-card") : null;
    const media = card === null ? null : card.querySelector("[data-hover-src]");
    if (!(media instanceof HTMLElement) || media.dataset.hoverReady === "true") {
      return;
    }
    media.dataset.hoverReady = "true";
    media.appendChild(createProductImage(media.dataset.hoverSrc ?? "", { className: "product-img product-img--hover", loading: "eager", secondary: true }));
  });

  grid.addEventListener("click", (event) => {
    const target = event.target;
    const button = target instanceof Element ? target.closest("button[data-action]") : null;
    if (!(button instanceof HTMLButtonElement)) {
      return;
    }

    const product = ctx.repository.byId.get(button.dataset.productId ?? "");
    if (product === undefined) {
      return;
    }

    if (button.dataset.action === "add") {
      const onlyVariant = product.variants[0];
      cartCommands.add(product, onlyVariant.id, 1);
      return;
    }

    if (button.dataset.action === "choose") {
      // Hay que elegir tipo, aroma, talla…: se abre la ficha, igual que al pulsar el nombre.
      const link = button.closest(".product-card")?.querySelector(".product-card__link");
      if (link instanceof HTMLAnchorElement) {
        link.click();
      }
      return;
    }

    if (button.dataset.action === "favorite") {
      const wasFavorite = ctx.store.getState().favorites.includes(product.id);
      ctx.actions.toggleFavorite(product.id);
      ctx.toast.show(wasFavorite ? `Quitaste ${product.name} de favoritos.` : `Guardaste ${product.name} en favoritos.`);
      // El repintado crea un botón nuevo: se devuelve el foco al equivalente.
      restoreFocus(grid, product.id);
    }
  });
}

/**
 * Tras repintar, enfoca el botón de favorito del mismo producto.
 * @param {HTMLElement} grid
 * @param {string} productId
 * @returns {void}
 */
function restoreFocus(grid, productId) {
  const button = grid.querySelector(`button[data-action="favorite"][data-product-id="${CSS.escape(productId)}"]`);
  if (button instanceof HTMLButtonElement) {
    button.focus();
  }
}
