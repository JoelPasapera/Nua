// @ts-check

/**
 * @file Pestañas de la marca en la ficha de un producto.
 * Responsabilidad única: pintar, arriba de la ficha, las «líneas» de la marca
 * del producto (Savital: Shampoo · Acondicionador · Tratamientos) para pasar de
 * una a otra sin cerrar la ficha, y el acceso a todo lo de esa marca.
 *
 * Qué productos salen, en qué orden y con qué rótulo lo decide
 * js/domain/brand-lines.js; aquí solo se dibujan. Cada pestaña es un enlace
 * normal a la página del producto (/p/…): quien la abre con Ctrl o en otra
 * pestaña del navegador llega a su ficha, y un clic normal la cambia sin
 * recargar (lo hace la ficha, que escucha los enlaces con data-slug).
 */

import { productPath } from "../../core/router.js";
import { el } from "../../lib/dom.js";

/** @typedef {import("../../domain/brand-lines.js").BrandLines} BrandLines */

/**
 * @typedef {Object} BrandLinesOptions
 * @property {() => void} onShowBrand  Se pidió ver todo lo de la marca en el catálogo.
 */

/**
 * @typedef {Object} BrandLinesView
 * @property {HTMLElement} element
 * @property {() => void} revealCurrent
 *   Deja a la vista la pestaña del producto abierto (si hay tantas que la fila se desplaza).
 *   Se llama con el elemento ya en la página: antes no tiene medidas.
 */

/**
 * @param {BrandLines} brandLines
 * @param {BrandLinesOptions} options
 * @returns {BrandLinesView | null} null si la marca no tiene más productos que enseñar.
 */
export function createBrandLines(brandLines, options) {
  if (brandLines.lines.length === 0) {
    return null;
  }

  const tabs = brandLines.lines.map((line) => {
    /** @type {Record<string, string>} */
    const attrs = { href: productPath(line.product.slug) };
    if (line.current) {
      attrs["aria-current"] = "page";
    }
    return el("li", { className: "brand-lines__item" }, [
      el("a", { className: "brand-lines__tab", text: line.label, attrs, dataset: { slug: line.product.slug } }),
    ]);
  });

  // Si la marca tiene más productos de los que caben en pestañas, la última lleva a todos.
  const hidden = brandLines.total - brandLines.lines.length;
  if (hidden > 0) {
    tabs.push(el("li", { className: "brand-lines__item" }, [
      el("button", {
        className: "brand-lines__tab brand-lines__tab--all",
        text: `Ver los ${brandLines.total}`,
        attrs: { type: "button" },
        on: { click: options.onShowBrand },
      }),
    ]));
  }

  const list = el("ul", { className: "brand-lines__tabs" }, tabs);

  const element = el("nav", { className: "brand-lines", attrs: { "aria-label": `Productos de ${brandLines.brand}` } }, [
    el("button", {
      className: "brand-lines__brand mono",
      text: brandLines.brand,
      attrs: { type: "button", title: `Ver todo lo de ${brandLines.brand}` },
      on: { click: options.onShowBrand },
    }),
    list,
  ]);

  return {
    element,
    revealCurrent() {
      const current = list.querySelector('[aria-current="page"]');
      if (!(current instanceof HTMLElement)) {
        return;
      }
      // Solo se mueve la fila de pestañas (no la ficha): la pestaña abierta queda centrada en ella.
      const offset = current.offsetLeft - list.offsetLeft - (list.clientWidth - current.offsetWidth) / 2;
      list.scrollLeft = Math.max(0, offset);
    },
  };
}
