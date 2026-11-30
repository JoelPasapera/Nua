// @ts-check

/**
 * @file Geometría para encajar una foto en un recuadro.
 * Responsabilidad única: calcular dónde queda una foto que se muestra entera
 * dentro de un recuadro, y el tamaño de la «imagen de prolongación» con la que
 * se pinta lo que sobra.
 *
 * La imagen de prolongación es una cuadrícula de 3 × 3 celdas, cada una con
 * la proporción de la foto:
 *
 *        ┌──────┬──────┬──────┐
 *        │      │ arriba│     │   Las celdas de los lados repiten el borde de
 *        ├──────┼──────┼──────┤   la foto que tienen al lado, estirado hacia
 *        │ izq. │ FOTO │ der. │   fuera. Colocada con su celda central justo
 *        ├──────┼──────┼──────┤   debajo de la foto, el borde «continúa» hasta
 *        │      │ abajo│      │   llenar el recuadro.
 *        └──────┴──────┴──────┘
 *
 * La usan la tienda (como fondo CSS) y el panel (al dibujar la tarjeta para
 * compartir y el catálogo PDF). Funciones puras: se prueban en Node.
 */

/**
 * Tamaño en píxeles.
 * @typedef {Object} Size
 * @property {number} width
 * @property {number} height
 */

/**
 * Rectángulo en píxeles.
 * @typedef {Object} Rect
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 */

/**
 * Lado mayor de una celda, en píxeles. Con tan pocos píxeles la prolongación
 * sale suavizada (el navegador la interpola al ampliarla) y pesa menos de 1 KB.
 * Se prueba todo el rango para elegir la celda cuya proporción se parezca más
 * a la de la foto: si no coinciden, la celda central no casa con la foto.
 */
const MIN_CELL_SIDE = 16;
const MAX_CELL_SIDE = 28;

/** Lado menor mínimo de una celda: por debajo, una foto muy alargada se quedaría sin franja. */
const MIN_SHORT_SIDE = 2;

/**
 * Dónde queda una imagen que se muestra entera y centrada en un recuadro
 * (lo mismo que hace `object-fit: contain`).
 * @param {number} boxWidth
 * @param {number} boxHeight
 * @param {number} imageWidth
 * @param {number} imageHeight
 * @returns {Rect}  Relativo a la esquina superior izquierda del recuadro.
 */
export function containRect(boxWidth, boxHeight, imageWidth, imageHeight) {
  if (imageWidth <= 0 || imageHeight <= 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  const scale = Math.min(boxWidth / imageWidth, boxHeight / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  return { x: (boxWidth - width) / 2, y: (boxHeight - height) / 2, width, height };
}

/**
 * Tamaño de una celda de la imagen de prolongación para una foto.
 * @param {number} imageWidth
 * @param {number} imageHeight
 * @returns {Size}  Enteros; su proporción es la más cercana posible a la de la foto.
 */
export function extensionCell(imageWidth, imageHeight) {
  const aspect = imageWidth / imageHeight;
  const isWide = aspect >= 1;

  /** @type {Size} */
  let best = { width: MIN_CELL_SIDE, height: MIN_CELL_SIDE };
  let bestError = Number.POSITIVE_INFINITY;

  for (let longSide = MIN_CELL_SIDE; longSide <= MAX_CELL_SIDE; longSide += 1) {
    const shortSide = Math.max(MIN_SHORT_SIDE, Math.round(isWide ? longSide / aspect : longSide * aspect));
    const width = isWide ? longSide : shortSide;
    const height = isWide ? shortSide : longSide;
    const error = Math.abs(width / height - aspect);
    if (error < bestError) {
      best = { width, height };
      bestError = error;
    }
  }
  return best;
}

/**
 * Tamaño de la imagen de prolongación dentro de un recuadro **cuadrado**, en
 * porcentajes del recuadro (el valor de `background-size`). Sirve para pintarla
 * como fondo de la propia foto cuando se sabe que su caja es cuadrada (las
 * estampas del buscador y del escaparate), sin necesidad de otra capa.
 * @param {number} imageWidth
 * @param {number} imageHeight
 * @returns {Size}  Porcentajes: 300 × 300 para una foto cuadrada.
 */
export function squareExtensionSize(imageWidth, imageHeight) {
  const photo = containRect(100, 100, imageWidth, imageHeight);
  return { width: photo.width * 3, height: photo.height * 3 };
}

/**
 * Dónde se coloca la imagen de prolongación para que su celda central quede
 * exactamente debajo de la foto: centrada en el recuadro y tres veces más
 * grande que la foto ya encajada.
 * @param {number} boxWidth
 * @param {number} boxHeight
 * @param {number} imageWidth
 * @param {number} imageHeight
 * @returns {Rect}  Relativo al recuadro; sobresale de él (hay que recortar).
 */
export function extensionRect(boxWidth, boxHeight, imageWidth, imageHeight) {
  const photo = containRect(boxWidth, boxHeight, imageWidth, imageHeight);
  return {
    x: photo.x - photo.width,
    y: photo.y - photo.height,
    width: photo.width * 3,
    height: photo.height * 3,
  };
}
