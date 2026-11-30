// @ts-check

/**
 * @file Estados de carga y de error del catálogo.
 * Responsabilidad única: mostrar un esqueleto mientras llega el catálogo y un
 * mensaje con reintento si falla la descarga.
 *
 * Si el servidor ya trajo pintada la primera página de productos, no hay nada
 * que esperar a la vista: se deja tal cual hasta que la tienda la sustituya por
 * la suya (idéntica). Cambiarla por un esqueleto haría parpadear la página.
 */

import { el, findElement, replaceChildren } from "../lib/dom.js";

/** Tarjetas de esqueleto mientras se carga. */
const SKELETON_CARDS = 8;

/**
 * @returns {void}
 */
export function showCatalogLoading() {
  const grid = findElement("[data-product-grid]", HTMLElement);
  if (grid === null) {
    return;
  }

  grid.setAttribute("aria-busy", "true");
  const paintedByServer = grid.querySelector(".product-card") !== null;
  if (paintedByServer) {
    return;
  }

  const cards = Array.from({ length: SKELETON_CARDS }, () =>
    el("li", { className: "skeleton-card", attrs: { "aria-hidden": "true" } }, [
      el("span", { className: "skeleton-card__media" }),
      el("span", { className: "skeleton-card__line" }),
      el("span", { className: "skeleton-card__line skeleton-card__line--short" }),
    ]),
  );
  replaceChildren(grid, cards);

  const count = findElement("[data-result-count]", HTMLElement);
  if (count !== null) {
    count.textContent = "Cargando catálogo…";
  }
}

/**
 * @param {unknown} error
 * @param {() => void} retry
 * @returns {void}
 */
export function showCatalogError(error, retry) {
  const grid = findElement("[data-product-grid]", HTMLElement);
  if (grid === null) {
    return;
  }

  const isFileProtocol = location.protocol === "file:";
  const detail = isFileProtocol
    ? "Abriste la página como archivo. Sírvela con un servidor local (por ejemplo, python -m http.server) y vuelve a entrar."
    : "Revisa tu conexión y vuelve a intentarlo.";

  console.error("[catálogo]", error);
  grid.setAttribute("aria-busy", "false");

  replaceChildren(grid, [
    el("li", { className: "empty-state catalog-error", attrs: { role: "alert" } }, [
      el("p", { className: "empty-state__title", text: "No pudimos cargar el catálogo." }),
      el("p", { text: detail }),
      el("button", { className: "button", text: "Reintentar", attrs: { type: "button" }, on: { click: retry } }),
    ]),
  ]);

  const count = findElement("[data-result-count]", HTMLElement);
  if (count !== null) {
    count.textContent = "";
  }
}
