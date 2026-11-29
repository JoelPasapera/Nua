// @ts-check

/**
 * @file Colocación de la tarjeta del tutorial.
 * Responsabilidad única: decidir dónde va la tarjeta respecto al elemento señalado,
 * sin tocar el DOM (función pura, probada en tests/).
 *
 * Orden de preferencia: debajo, encima, a la derecha, a la izquierda. Se elige el
 * primer lado donde la tarjeta cabe entera; si no cabe en ninguno, va centrada
 * abajo de la pantalla. Siempre se mantiene dentro de la ventana.
 */

/**
 * @typedef {Object} Rect
 * @property {number} top
 * @property {number} left
 * @property {number} width
 * @property {number} height
 */

/**
 * @typedef {Object} Size
 * @property {number} width
 * @property {number} height
 */

/** @typedef {"below" | "above" | "right" | "left" | "center" | "bottom"} Placement */

/**
 * @typedef {Object} CardPosition
 * @property {number} top
 * @property {number} left
 * @property {Placement} placement
 */

/**
 * Limita un valor a un intervalo; si el intervalo está invertido, gana el mínimo.
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function clamp(value, min, max) {
  if (max < min) {
    return min;
  }
  return Math.min(Math.max(value, min), max);
}

/**
 * Agranda un rectángulo `pad` píxeles por cada lado (el hueco del foco).
 * @param {Rect} rect
 * @param {number} pad
 * @returns {Rect}
 */
export function padRect(rect, pad) {
  return {
    top: rect.top - pad,
    left: rect.left - pad,
    width: rect.width + pad * 2,
    height: rect.height + pad * 2,
  };
}

/**
 * Calcula la posición de la tarjeta.
 * @param {Rect | null} target    Rectángulo del elemento (ya con margen); null = sin elemento.
 * @param {Size} card             Tamaño de la tarjeta.
 * @param {Size} viewport         Tamaño de la ventana.
 * @param {number} [gap]          Separación entre el elemento y la tarjeta.
 * @param {number} [margin]       Distancia mínima a los bordes de la ventana.
 * @returns {CardPosition}
 */
export function placeCard(target, card, viewport, gap = 12, margin = 12) {
  const maxLeft = viewport.width - card.width - margin;
  const maxTop = viewport.height - card.height - margin;

  if (target === null) {
    return {
      top: clamp((viewport.height - card.height) / 2, margin, maxTop),
      left: clamp((viewport.width - card.width) / 2, margin, maxLeft),
      placement: "center",
    };
  }

  const centeredLeft = clamp(target.left + target.width / 2 - card.width / 2, margin, maxLeft);
  const centeredTop = clamp(target.top + target.height / 2 - card.height / 2, margin, maxTop);
  const targetBottom = target.top + target.height;
  const targetRight = target.left + target.width;

  const below = targetBottom + gap;
  if (below + card.height <= viewport.height - margin) {
    return { top: below, left: centeredLeft, placement: "below" };
  }

  const above = target.top - gap - card.height;
  if (above >= margin) {
    return { top: above, left: centeredLeft, placement: "above" };
  }

  const right = targetRight + gap;
  if (right + card.width <= viewport.width - margin) {
    return { top: centeredTop, left: right, placement: "right" };
  }

  const left = target.left - gap - card.width;
  if (left >= margin) {
    return { top: centeredTop, left, placement: "left" };
  }

  // El elemento ocupa casi toda la pantalla: la tarjeta va abajo, encima de él.
  return {
    top: clamp(maxTop, margin, maxTop),
    left: clamp((viewport.width - card.width) / 2, margin, maxLeft),
    placement: "bottom",
  };
}
