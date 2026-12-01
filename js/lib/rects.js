// @ts-check

/**
 * @file Operaciones con rectángulos de pantalla.
 * Responsabilidad única: geometría pura (sin DOM) para saber qué parte de un
 * elemento queda a la vista y cuánto hay que desplazar para enseñarlo.
 * La usa js/lib/viewing-area.js, que es quien mira el DOM.
 */

/**
 * @typedef {Object} Rect
 * @property {number} top
 * @property {number} left
 * @property {number} width
 * @property {number} height
 */

/**
 * Parte común de dos rectángulos. Si no se tocan, el resultado no tiene área
 * (ancho o alto 0), pero conserva una posición válida.
 * @param {Rect} a
 * @param {Rect} b
 * @returns {Rect}
 */
export function intersectRects(a, b) {
  const top = Math.max(a.top, b.top);
  const left = Math.max(a.left, b.left);
  const bottom = Math.min(a.top + a.height, b.top + b.height);
  const right = Math.min(a.left + a.width, b.left + b.width);

  return {
    top,
    left,
    width: Math.max(right - left, 0),
    height: Math.max(bottom - top, 0),
  };
}

/**
 * Quita de un rectángulo una franja de arriba: la que tapa una pieza fija
 * (una cabecera, un buscador que se queda pegado).
 * @param {Rect} rect
 * @param {number} strip  Alto de la franja, en píxeles.
 * @returns {Rect}
 */
export function withoutTopStrip(rect, strip) {
  const covered = Math.min(Math.max(strip, 0), rect.height);

  return {
    top: rect.top + covered,
    left: rect.left,
    width: rect.width,
    height: rect.height - covered,
  };
}

/**
 * Lo que queda a la vista de `rect` cuando `cover` está pintado encima.
 *
 * - Si no se pisan (o `cover` no ocupa sitio, como una pieza oculta), `rect` tal cual.
 * - Si `cover` tapa el comienzo o el final, queda el trozo libre.
 * - Si lo corta por el medio, queda el trozo libre más alto (un foco solo
 *   puede señalar un rectángulo).
 * - Si lo tapa entero, queda un rectángulo sin alto.
 *
 * @param {Rect} rect
 * @param {Rect} cover
 * @returns {Rect}
 */
export function uncoveredBand(rect, cover) {
  const coverTakesSpace = cover.width > 0 && cover.height > 0;
  if (!coverTakesSpace) {
    return rect;
  }

  const rectBottom = rect.top + rect.height;
  const rectRight = rect.left + rect.width;
  const coverBottom = cover.top + cover.height;
  const coverRight = cover.left + cover.width;

  const overlapsAcross = cover.left < rectRight && rect.left < coverRight;
  const overlapsDown = cover.top < rectBottom && rect.top < coverBottom;
  if (!overlapsAcross || !overlapsDown) {
    return rect;
  }

  const freeAbove = Math.max(cover.top - rect.top, 0);
  const freeBelow = Math.max(rectBottom - coverBottom, 0);

  if (freeBelow >= freeAbove) {
    return {
      top: rectBottom - freeBelow,
      left: rect.left,
      width: rect.width,
      height: freeBelow,
    };
  }

  return {
    top: rect.top,
    left: rect.left,
    width: rect.width,
    height: freeAbove,
  };
}

/**
 * Cuánto hay que desplazar el contenido para que `rect` quede bien colocado
 * dentro de `view`. Positivo = avanzar (el contenido sube); negativo = retroceder.
 *
 * - Si cabe entero, se centra: deja sitio alrededor para lo que lo acompañe.
 * - Si es más alto que la zona, se alinea su comienzo, que es por donde se
 *   empieza a mirar.
 *
 * @param {Rect} rect  Rectángulo del elemento.
 * @param {Rect} view  Zona en la que debe verse.
 * @returns {number}
 */
export function scrollDeltaToShow(rect, view) {
  if (rect.height > view.height) {
    return rect.top - view.top;
  }

  const rectMiddle = rect.top + rect.height / 2;
  const viewMiddle = view.top + view.height / 2;
  return rectMiddle - viewMiddle;
}
