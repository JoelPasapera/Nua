// @ts-check

/**
 * @file Qué parte de un elemento se ve de verdad, y cómo desplazar hasta enseñarlo.
 * Responsabilidad única: tener en cuenta los contenedores con desplazamiento que
 * rodean a un elemento y las piezas fijas que tapan parte de ellos (una cabecera,
 * un buscador que se queda pegado arriba).
 *
 * Por qué no basta con `element.scrollIntoView()`:
 *
 * - Desplaza todos los contenedores, también la página cuando el elemento vive en
 *   una barra lateral fija: la página se mueve sin que el elemento cambie de sitio.
 * - No dice qué parte queda a la vista, y eso hace falta para señalar un elemento
 *   más alto que su contenedor (la lista de productos) sin pintar encima de lo fijo.
 *
 * La franja que tapa lo fijo, a efectos de desplazar, no se mide aquí: la declara
 * el CSS de cada contenedor con `scroll-padding-block-start`, que es lo mismo que
 * usa el navegador cuando desplaza por su cuenta (al tabular hasta un campo, por
 * ejemplo). Así los dos desplazamientos coinciden.
 */

import { intersectRects, scrollDeltaToShow, uncoveredBand, withoutTopStrip } from "./rects.js";

/** @typedef {import("./rects.js").Rect} Rect */

/**
 * @typedef {Object} ScrollFrame
 * @property {HTMLElement | null} scroller  Contenedor con desplazamiento; null = la ventana.
 * @property {boolean} pinned  ¿El elemento va fijo dentro de él? Entonces desplazarlo no lo mueve.
 */

/**
 * Rectángulo de un elemento en coordenadas de la ventana.
 * @param {Element} element
 * @returns {Rect}
 */
function rectOf(element) {
  const box = element.getBoundingClientRect();
  return { top: box.top, left: box.left, width: box.width, height: box.height };
}

/**
 * Rectángulo de la ventana.
 * @returns {Rect}
 */
function windowRect() {
  return { top: 0, left: 0, width: window.innerWidth, height: window.innerHeight };
}

/**
 * Lee una medida CSS ya resuelta («141.5px»). Lo que no sea un número («auto») vale 0.
 * @param {string} value
 * @returns {number}
 */
function pixels(value) {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Contenedores que rodean al elemento y recortan o desplazan su contenido, de
 * dentro hacia fuera; el último es siempre la ventana.
 *
 * `pinned` se calcula por tramos: un elemento `sticky` va fijo respecto a su
 * contenedor más cercano, pero se mueve con él cuando se desplaza el siguiente.
 * Uno `fixed` va fijo respecto a la ventana, y ahí termina el recorrido.
 *
 * @param {HTMLElement} element
 * @returns {ScrollFrame[]}
 */
function scrollFramesOf(element) {
  /** @type {ScrollFrame[]} */
  const frames = [];
  let pinned = false;

  /** @type {HTMLElement | null} */
  let node = element;
  while (node !== null && node !== document.documentElement) {
    const style = getComputedStyle(node);

    const isContainer = node !== element && style.overflowY !== "visible";
    if (isContainer) {
      frames.push({ scroller: node, pinned });
      pinned = false;
    }

    if (style.position === "fixed") {
      frames.push({ scroller: null, pinned: true });
      return frames;
    }
    if (style.position === "sticky") {
      pinned = true;
    }

    node = node.parentElement;
  }

  frames.push({ scroller: null, pinned });
  return frames;
}

/**
 * Caja de un contenedor en coordenadas de la ventana.
 * @param {ScrollFrame} frame
 * @returns {Rect}
 */
function frameBox(frame) {
  if (frame.scroller === null) {
    return windowRect();
  }
  return rectOf(frame.scroller);
}

/**
 * Zona de un contenedor en la que conviene dejar lo que se quiere enseñar: su
 * caja menos la franja de arriba que su CSS declara tapada.
 * @param {ScrollFrame} frame
 * @returns {Rect}
 */
function frameShowArea(frame) {
  const styled = frame.scroller ?? document.documentElement;
  const coveredStrip = pixels(getComputedStyle(styled).scrollPaddingTop);
  return withoutTopStrip(frameBox(frame), coveredStrip);
}

/**
 * Desplaza un contenedor (o la ventana). El salto es inmediato, porque quien llama
 * mide justo después: vale mientras el CSS no pida desplazamiento suave
 * (`scroll-behavior`) para ese contenedor, y este proyecto no lo pide.
 * @param {ScrollFrame} frame
 * @param {number} delta  Píxeles a avanzar (negativo = retroceder).
 * @returns {void}
 */
function scrollFrameBy(frame, delta) {
  if (frame.scroller === null) {
    window.scrollBy(0, delta);
  } else {
    frame.scroller.scrollTop += delta;
  }
}

/**
 * Desplaza lo justo para enseñar el elemento: centrado si cabe, por su comienzo
 * si no. No toca los contenedores en los que el elemento va fijo.
 * @param {HTMLElement} element
 * @returns {void}
 */
export function bringIntoView(element) {
  for (const frame of scrollFramesOf(element)) {
    if (frame.pinned) {
      continue;
    }
    // Se mide en cada vuelta: el desplazamiento del contenedor anterior ya movió el elemento.
    const delta = scrollDeltaToShow(rectOf(element), frameShowArea(frame));
    scrollFrameBy(frame, delta);
  }
}

/**
 * Parte del elemento que se ve ahora mismo: recortada a la ventana y a los
 * contenedores que la rodean, y sin lo que tapen las piezas fijas indicadas.
 *
 * @param {HTMLElement} element
 * @param {readonly HTMLElement[]} [covers]  Piezas que se pintan encima del contenido
 *   cuando se quedan pegadas. Las que contienen al elemento (o están dentro de él) no cuentan.
 * @returns {Rect}
 */
export function visiblePart(element, covers = []) {
  let part = rectOf(element);

  for (const frame of scrollFramesOf(element)) {
    part = intersectRects(part, frameBox(frame));
  }

  for (const cover of covers) {
    const isRelated = cover.contains(element) || element.contains(cover);
    if (!isRelated) {
      part = uncoveredBand(part, rectOf(cover));
    }
  }

  return part;
}
