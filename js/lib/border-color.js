// @ts-check

/**
 * @file Color liso del borde de una foto.
 * Responsabilidad única: mirar los píxeles del borde de una imagen y decir si
 * forman un fondo liso y opaco (una foto de estudio sobre blanco, por ejemplo)
 * y de qué color es. Si el borde es transparente (los renders del catálogo) o
 * variado (una foto con escenario), no hay color liso.
 * Función pura sobre los píxeles RGBA: se prueba en Node.
 */

/** Diferencia máxima por canal (0–255) para considerar dos píxeles del mismo color. */
const TOLERANCE = 18;

/** Proporción mínima de píxeles del borde que deben parecerse al color medio. */
const MIN_AGREEMENT = 0.9;

/** Opacidad mínima (0–255) para considerar un píxel opaco. */
const MIN_ALPHA = 250;

/**
 * @param {number} value
 * @returns {string}
 */
function hex(value) {
  return Math.round(value).toString(16).padStart(2, "0");
}

/**
 * @param {Uint8ClampedArray} rgba  Píxeles en filas, 4 bytes por píxel.
 * @param {number} width
 * @param {number} height
 * @returns {string | null}  "#rrggbb", o null si el borde no es un fondo liso y opaco.
 */
export function solidBorderColor(rgba, width, height) {
  if (width < 2 || height < 2 || rgba.length < width * height * 4) {
    return null;
  }
  /** @type {number[]} */
  const offsets = [];
  for (let x = 0; x < width; x += 1) {
    offsets.push(x * 4, ((height - 1) * width + x) * 4);
  }
  for (let y = 1; y < height - 1; y += 1) {
    offsets.push(y * width * 4, (y * width + width - 1) * 4);
  }

  let red = 0;
  let green = 0;
  let blue = 0;
  for (const offset of offsets) {
    if (rgba[offset + 3] < MIN_ALPHA) {
      return null;
    }
    red += rgba[offset];
    green += rgba[offset + 1];
    blue += rgba[offset + 2];
  }
  red /= offsets.length;
  green /= offsets.length;
  blue /= offsets.length;

  let agreeing = 0;
  for (const offset of offsets) {
    const close = Math.abs(rgba[offset] - red) <= TOLERANCE
      && Math.abs(rgba[offset + 1] - green) <= TOLERANCE
      && Math.abs(rgba[offset + 2] - blue) <= TOLERANCE;
    if (close) {
      agreeing += 1;
    }
  }
  if (agreeing / offsets.length < MIN_AGREEMENT) {
    return null;
  }
  return `#${hex(red)}${hex(green)}${hex(blue)}`;
}
