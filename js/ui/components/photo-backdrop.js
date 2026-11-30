// @ts-check

/**
 * @file Fondo del recuadro según la foto.
 * Responsabilidad única: cuando una foto de producto tiene fondo liso (por
 * ejemplo, blanco de estudio), pintar con ese color todo su recuadro en lugar
 * del papel cuadriculado, para que la foto no quede como un rectángulo pegado.
 * Las fotos con fondo transparente (los renders) siguen igual.
 *
 * Se mira la foto ya descargada en un lienzo diminuto (24 × 24): cuesta
 * microsegundos y no hace falta guardar nada extra en el catálogo.
 */

import { solidBorderColor } from "../../lib/border-color.js";

/** Lado del lienzo de muestra. */
const SAMPLE = 24;

/** Resultado por foto (una misma foto aparece en tarjeta, ficha y lista). */
/** @type {Map<string, string | null>} */
const cache = new Map();

/**
 * Color liso del borde de una foto ya cargada, o null.
 * @param {HTMLImageElement} image
 * @returns {string | null}
 */
function sample(image) {
  const known = cache.get(image.currentSrc);
  if (known !== undefined) {
    return known;
  }
  let color = null;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE;
    canvas.height = SAMPLE;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (context !== null) {
      // Se dibuja con su proporción real dentro del cuadrado: el borde de la foto queda en el borde del lienzo.
      context.drawImage(image, 0, 0, SAMPLE, SAMPLE);
      color = solidBorderColor(context.getImageData(0, 0, SAMPLE, SAMPLE).data, SAMPLE, SAMPLE);
    }
  } catch {
    color = null;
  }
  cache.set(image.currentSrc, color);
  return color;
}

/**
 * Aplica (o quita) el fondo liso a la foto y a su recuadro.
 * @param {HTMLImageElement} image
 * @returns {void}
 */
function apply(image) {
  if (image.naturalWidth === 0) {
    return;
  }
  const color = sample(image);
  const frame = image.closest("[data-photo-frame]");
  for (const node of frame instanceof HTMLElement ? [image, frame] : [image]) {
    if (color === null) {
      delete node.dataset.photoSolid;
      node.style.removeProperty("--photo-bg");
    } else {
      node.dataset.photoSolid = "true";
      node.style.setProperty("--photo-bg", color);
    }
  }
}

/**
 * Vigila una foto: al cargar (o al cambiar de foto), ajusta el fondo.
 * @param {HTMLImageElement} image
 * @returns {void}
 */
export function watchPhotoBackdrop(image) {
  image.addEventListener("load", () => apply(image));
  if (image.complete) {
    apply(image);
  }
}
