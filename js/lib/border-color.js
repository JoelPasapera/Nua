// @ts-check

/**
 * @file El borde de una foto.
 * Responsabilidad única: mirar los píxeles del borde de una imagen y decir si
 * la foto trae fondo propio (borde opaco: un afiche, una foto de estudio
 * sobre blanco) o es un recorte (borde transparente: los renders del
 * catálogo), y cuál es su color medio.
 *
 * De eso depende cómo se presenta: un recorte descansa sobre el papel
 * cuadriculado; una foto con fondo ocupa su recuadro entero (DESIGN.md).
 * Función pura sobre los píxeles RGBA: se prueba en Node.
 */

/** Opacidad mínima (0–255) para considerar opaco un píxel. */
const MIN_ALPHA = 250;

/**
 * @typedef {Object} BorderSummary
 * @property {boolean} opaque  true si todo el borde es opaco: la foto trae fondo propio.
 * @property {string} color    Color medio del borde, "#rrggbb" (solo tiene sentido si es opaco).
 */

/**
 * @param {number} value  0–255.
 * @returns {string}
 */
function hex(value) {
  return Math.round(value).toString(16).padStart(2, "0");
}

/**
 * Posiciones (en bytes) de los píxeles del borde: filas de arriba y abajo
 * completas, y columnas de los lados sin repetir las esquinas.
 * @param {number} width
 * @param {number} height
 * @returns {number[]}
 */
function borderOffsets(width, height) {
  /** @type {number[]} */
  const offsets = [];
  for (let x = 0; x < width; x += 1) {
    offsets.push(x * 4, ((height - 1) * width + x) * 4);
  }
  for (let y = 1; y < height - 1; y += 1) {
    offsets.push(y * width * 4, (y * width + width - 1) * 4);
  }
  return offsets;
}

/**
 * Resume el borde de una imagen.
 * @param {Uint8ClampedArray} rgba  Píxeles en filas, 4 bytes por píxel.
 * @param {number} width
 * @param {number} height
 * @returns {BorderSummary | null}  null si la muestra es demasiado pequeña o está incompleta.
 */
export function borderSummary(rgba, width, height) {
  if (width < 2 || height < 2 || rgba.length < width * height * 4) {
    return null;
  }

  let red = 0;
  let green = 0;
  let blue = 0;
  let opaque = true;
  const offsets = borderOffsets(width, height);

  for (const offset of offsets) {
    if (rgba[offset + 3] < MIN_ALPHA) {
      opaque = false;
    }
    red += rgba[offset];
    green += rgba[offset + 1];
    blue += rgba[offset + 2];
  }

  const count = offsets.length;
  return { opaque, color: `#${hex(red / count)}${hex(green / count)}${hex(blue / count)}` };
}
