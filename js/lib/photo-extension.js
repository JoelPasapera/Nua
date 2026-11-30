// @ts-check

/**
 * @file Imagen de prolongación de una foto.
 * Responsabilidad única: dibujar, en un lienzo diminuto, la foto rodeada por
 * la continuación de sus cuatro bordes (la cuadrícula de 3 × 3 celdas que
 * describe photo-fit.js). Con ella se rellena el recuadro de una foto que no
 * tiene su misma proporción, sin recortarla y sin bandas de otro color.
 *
 * Es deliberadamente pequeña (unas decenas de píxeles): al ampliarla, el
 * navegador la interpola y los bordes salen suavizados, que es lo que se
 * quiere; un borde con letras o detalles no deja rayas. Dibujarla cuesta
 * menos de un milisegundo y se hace una vez por foto.
 */

import { extensionCell } from "./photo-fit.js";

/** @typedef {import("./photo-fit.js").Size} Size */

/**
 * @typedef {Object} PhotoExtension
 * @property {HTMLCanvasElement} canvas  3 × 3 celdas; la del centro es la foto.
 * @property {Size} cell                 Tamaño de cada celda, en píxeles del lienzo.
 */

/**
 * La versión reducida de la foto mide el doble que una celda: así cada uno de
 * sus píxeles de borde promedia una franja de alrededor del 2 % de la foto,
 * suficiente para no copiar los defectos de compresión del borde.
 */
const SMALL_FACTOR = 2;

/**
 * @param {number} width
 * @param {number} height
 * @returns {HTMLCanvasElement}
 */
function createCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * Contexto 2D con el suavizado de mejor calidad.
 * @param {HTMLCanvasElement} canvas
 * @returns {CanvasRenderingContext2D | null}
 */
function smoothContext(canvas) {
  const context = canvas.getContext("2d");
  if (context !== null) {
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
  }
  return context;
}

/**
 * Reduce una imagen por mitades sucesivas hasta el tamaño pedido. Reducirla de
 * un solo paso (800 → 40 px) salta píxeles y el color del borde saldría al azar.
 * @param {CanvasImageSource} source
 * @param {number} width
 * @param {number} height
 * @param {Size} target
 * @returns {HTMLCanvasElement | null}
 */
function shrink(source, width, height, target) {
  /** @type {CanvasImageSource} */
  let current = source;
  let currentWidth = width;
  let currentHeight = height;

  while (currentWidth / 2 >= target.width && currentHeight / 2 >= target.height) {
    const halfWidth = Math.max(1, Math.round(currentWidth / 2));
    const halfHeight = Math.max(1, Math.round(currentHeight / 2));
    const half = createCanvas(halfWidth, halfHeight);
    const context = smoothContext(half);
    if (context === null) {
      return null;
    }
    context.drawImage(current, 0, 0, halfWidth, halfHeight);
    current = half;
    currentWidth = halfWidth;
    currentHeight = halfHeight;
  }

  const result = createCanvas(target.width, target.height);
  const context = smoothContext(result);
  if (context === null) {
    return null;
  }
  context.drawImage(current, 0, 0, target.width, target.height);
  return result;
}

/**
 * Dibuja la imagen de prolongación de una foto.
 * @param {CanvasImageSource} source   La foto ya cargada (<img> o ImageBitmap).
 * @param {number} width               Ancho real de la foto, en píxeles.
 * @param {number} height              Alto real de la foto.
 * @param {string} fallbackColor       Color para lo que no se pueda dibujar ("#rrggbb").
 * @returns {PhotoExtension | null}    null si el navegador no pudo crear el lienzo.
 */
export function buildPhotoExtension(source, width, height, fallbackColor) {
  if (width <= 0 || height <= 0) {
    return null;
  }
  const cell = extensionCell(width, height);
  const small = shrink(source, width, height, { width: cell.width * SMALL_FACTOR, height: cell.height * SMALL_FACTOR });
  if (small === null) {
    return null;
  }

  const canvas = createCanvas(cell.width * 3, cell.height * 3);
  const context = smoothContext(canvas);
  if (context === null) {
    return null;
  }
  context.fillStyle = fallbackColor;
  context.fillRect(0, 0, canvas.width, canvas.height);

  const lastColumn = small.width - 1;
  const lastRow = small.height - 1;
  const columns = [0, cell.width, cell.width * 2];
  const rows = [0, cell.height, cell.height * 2];

  /**
   * Copia un trozo de la foto reducida en una celda, estirándolo para llenarla.
   * @param {number} sourceX
   * @param {number} sourceY
   * @param {number} sourceWidth
   * @param {number} sourceHeight
   * @param {number} column  0, 1 o 2.
   * @param {number} row     0, 1 o 2.
   * @returns {void}
   */
  const fillCell = (sourceX, sourceY, sourceWidth, sourceHeight, column, row) => {
    context.drawImage(small, sourceX, sourceY, sourceWidth, sourceHeight, columns[column], rows[row], cell.width, cell.height);
  };

  // Esquinas: el píxel de cada esquina.
  fillCell(0, 0, 1, 1, 0, 0);
  fillCell(lastColumn, 0, 1, 1, 2, 0);
  fillCell(0, lastRow, 1, 1, 0, 2);
  fillCell(lastColumn, lastRow, 1, 1, 2, 2);
  // Lados: la fila o la columna del borde, estirada hacia fuera.
  fillCell(0, 0, small.width, 1, 1, 0);
  fillCell(0, lastRow, small.width, 1, 1, 2);
  fillCell(0, 0, 1, small.height, 0, 1);
  fillCell(lastColumn, 0, 1, small.height, 2, 1);
  // Centro: la propia foto (queda oculta bajo la foto real; evita una junta visible).
  fillCell(0, 0, small.width, small.height, 1, 1);

  return { canvas, cell };
}
