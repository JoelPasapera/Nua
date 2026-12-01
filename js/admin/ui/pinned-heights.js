// @ts-check

/**
 * @file Piezas del panel que se quedan fijas al desplazar, y su alto real.
 * Responsabilidad única: saber cuáles son (la cabecera y el bloque del buscador
 * de la lista), medirlas y publicar su alto en variables CSS que usa la hoja del
 * panel (css/admin.css):
 *
 * - `--admin-header-height`: la barra lateral se ancla justo debajo de la cabecera.
 * - `--admin-find-height`: lo que se desplaza hasta quedar a la vista dentro de la
 *   barra (un producto al tabular, un paso del tutorial) no se queda debajo del
 *   buscador.
 *
 * Ninguna de las dos mide siempre lo mismo. Los botones de la cabecera se reparten
 * en una o dos filas según el ancho de la ventana, y debajo aparecen o no el aviso
 * de la clave y el contador de publicaciones; el bloque del buscador crece cuando
 * se abre la selección múltiple. Con un alto fijo escrito en el CSS, la barra
 * lateral quedaba metida debajo de la cabecera en cuanto esta crecía.
 */

import { requireElement } from "../../lib/dom.js";

/**
 * @typedef {Object} PinnedPiece
 * @property {string} selector  Elemento que se mide.
 * @property {string} variable  Variable CSS en la que se publica su alto.
 */

/** @type {readonly PinnedPiece[]} */
const PINNED_PIECES = Object.freeze([
  { selector: ".admin-header", variable: "--admin-header-height" },
  { selector: ".admin-list__find", variable: "--admin-find-height" },
]);

/**
 * Piezas fijas que existen ahora mismo en la página. Las usa también el tutorial,
 * para no señalar lo que queda debajo de ellas.
 * @returns {HTMLElement[]}
 */
export function findPinnedPieces() {
  /** @type {HTMLElement[]} */
  const found = [];
  for (const piece of PINNED_PIECES) {
    const element = document.querySelector(piece.selector);
    if (element instanceof HTMLElement) {
      found.push(element);
    }
  }
  return found;
}

/**
 * Escribe el alto actual de un elemento en su variable. Va con sus decimales:
 * redondearlo dejaría una rendija o un solape de un píxel.
 * @param {HTMLElement} element
 * @param {string} variable
 * @returns {void}
 */
function publishHeight(element, variable) {
  const height = element.getBoundingClientRect().height;
  document.documentElement.style.setProperty(variable, `${height}px`);
}

/**
 * Publica el alto de las piezas fijas y lo mantiene al día.
 * @returns {void}
 */
export function initPinnedHeights() {
  /** @type {Map<Element, string>} Variable que corresponde a cada elemento observado. */
  const variableOf = new Map();

  // El observador avisa cada vez que una pieza cambia de tamaño, sea por la ventana o por su contenido.
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const variable = variableOf.get(entry.target);
      if (variable !== undefined && entry.target instanceof HTMLElement) {
        publishHeight(entry.target, variable);
      }
    }
  });

  for (const piece of PINNED_PIECES) {
    const element = requireElement(piece.selector, HTMLElement);
    variableOf.set(element, piece.variable);
    publishHeight(element, piece.variable);
    observer.observe(element);
  }
}
