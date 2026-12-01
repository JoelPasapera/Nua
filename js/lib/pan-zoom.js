// @ts-check

/**
 * @file Matemática de ampliar y arrastrar una imagen dentro de un visor.
 * Responsabilidad única: dada la vista actual (cuánto está ampliada la imagen
 * y hacia dónde está desplazada), calcular la siguiente al ampliar alrededor
 * de un punto o al arrastrar, sin dejar que la imagen se salga del visor.
 * Funciones puras: no tocan el DOM y se prueban en Node.
 *
 * Coordenadas: todo se mide desde el centro del visor, en píxeles CSS. El
 * desplazamiento (x, y) dice dónde está el centro de la imagen respecto de ese
 * centro. Con escala 1 la imagen cabe entera y está centrada.
 */

/** Escala mínima: la imagen entera dentro del visor. */
export const MIN_SCALE = 1;

/** Ampliación mínima que se ofrece siempre, aunque la foto sea pequeña. */
const LEAST_MAX_SCALE = 2.5;

/** Tope de ampliación: más allá solo se ven píxeles. */
const GREATEST_MAX_SCALE = 5;

/** Cuántos píxeles de pantalla puede llegar a ocupar cada píxel de la foto. */
const SCREEN_PIXELS_PER_IMAGE_PIXEL = 2;

/**
 * Cómo se está viendo la imagen.
 * @typedef {Object} View
 * @property {number} scale  1 = la imagen cabe entera en el visor.
 * @property {number} x      Desplazamiento horizontal del centro de la imagen, en px.
 * @property {number} y      Desplazamiento vertical, en px.
 */

/**
 * Medidas del visor y de la imagen encajada en él.
 * @typedef {Object} Frame
 * @property {number} viewWidth    Ancho del visor, en px.
 * @property {number} viewHeight   Alto del visor, en px.
 * @property {number} imageWidth   Ancho de la imagen con escala 1 (ya encajada), en px.
 * @property {number} imageHeight  Alto de la imagen con escala 1, en px.
 */

/**
 * Un punto medido desde el centro del visor.
 * @typedef {Object} Point
 * @property {number} x
 * @property {number} y
 */

/** La vista inicial: imagen entera y centrada. */
export const FITTED = Object.freeze({ scale: MIN_SCALE, x: 0, y: 0 });

/**
 * @param {number} value
 * @param {number} low
 * @param {number} high
 * @returns {number}
 */
function clamp(value, low, high) {
  // El «+ 0» convierte un cero negativo (−0, que sale al acotar entre −0 y 0) en cero corriente.
  return Math.min(high, Math.max(low, value)) + 0;
}

/**
 * Hasta dónde se puede ampliar una foto: lo bastante para que cada píxel suyo
 * ocupe dos de la pantalla (más allá no aparece detalle nuevo), con un mínimo
 * para que ampliar siempre haga algo y un tope.
 * @param {Frame} frame
 * @param {number} naturalWidth       Ancho real de la foto, en píxeles.
 * @param {number} devicePixelRatio   Píxeles de pantalla por píxel CSS.
 * @returns {number}
 */
export function maxScaleFor(frame, naturalWidth, devicePixelRatio) {
  if (frame.imageWidth <= 0 || naturalWidth <= 0) {
    return LEAST_MAX_SCALE;
  }
  // Escala a la que un píxel de la foto coincide con un píxel de la pantalla.
  const nativeScale = naturalWidth / (frame.imageWidth * Math.max(1, devicePixelRatio));
  return clamp(nativeScale * SCREEN_PIXELS_PER_IMAGE_PIXEL, LEAST_MAX_SCALE, GREATEST_MAX_SCALE);
}

/**
 * Ajusta una vista a lo permitido: la escala dentro de sus límites y la imagen
 * sin dejar hueco entre su borde y el del visor (si es más pequeña que el
 * visor en un eje, queda centrada en ese eje).
 * @param {View} view
 * @param {Frame} frame
 * @param {number} maxScale
 * @returns {View}
 */
export function clampView(view, frame, maxScale) {
  const scale = clamp(view.scale, MIN_SCALE, Math.max(MIN_SCALE, maxScale));
  const reachX = Math.max(0, (frame.imageWidth * scale - frame.viewWidth) / 2);
  const reachY = Math.max(0, (frame.imageHeight * scale - frame.viewHeight) / 2);
  return {
    scale,
    x: clamp(view.x, -reachX, reachX),
    y: clamp(view.y, -reachY, reachY),
  };
}

/**
 * Amplía o reduce alrededor de un punto: lo que había bajo ese punto (el
 * dedo, el cursor) sigue bajo él después de cambiar la escala.
 * @param {View} view
 * @param {number} factor   Mayor que 1 amplía; menor, reduce.
 * @param {Point} point     Punto fijo, medido desde el centro del visor.
 * @param {Frame} frame
 * @param {number} maxScale
 * @returns {View}
 */
export function zoomAbout(view, factor, point, frame, maxScale) {
  const scale = clamp(view.scale * factor, MIN_SCALE, Math.max(MIN_SCALE, maxScale));
  const ratio = scale / view.scale;
  return clampView(
    {
      scale,
      x: point.x - (point.x - view.x) * ratio,
      y: point.y - (point.y - view.y) * ratio,
    },
    frame,
    maxScale,
  );
}

/**
 * Arrastra la imagen.
 * @param {View} view
 * @param {number} deltaX
 * @param {number} deltaY
 * @param {Frame} frame
 * @param {number} maxScale
 * @returns {View}
 */
export function panBy(view, deltaX, deltaY, frame, maxScale) {
  return clampView({ scale: view.scale, x: view.x + deltaX, y: view.y + deltaY }, frame, maxScale);
}

/**
 * ¿La imagen está ampliada? (con un margen para los redondeos de un pellizco)
 * @param {View} view
 * @returns {boolean}
 */
export function isZoomed(view) {
  return view.scale > MIN_SCALE + 0.01;
}
