// @ts-check

/**
 * @file Cómo se presenta cada foto en su recuadro.
 * Responsabilidad única: mirar una foto ya cargada y marcarla, junto con su
 * recuadro, según el tratamiento que le toca (DESIGN.md):
 *
 *   - Recorte (fondo transparente, como los renders): no se marca nada; la
 *     foto descansa sobre el papel cuadriculado, como siempre.
 *   - Con fondo propio (afiche, foto de estudio sobre blanco): «a sangre». La
 *     foto ocupa todo el recuadro, entera, y lo que sobre se pinta con la
 *     prolongación de sus propios bordes.
 *
 * Aquí solo se ponen marcas (atributos data-photo-…) y variables CSS; el
 * aspecto lo deciden las hojas de estilos (css/components/photo-frame.css y la
 * de cada componente). Las marcas no mueven nada de sitio —la foto ya cubre su
 * recuadro desde el principio—, así que la página no da saltos cuando llegan.
 * No hace falta guardar nada en el catálogo: se mira la propia foto, en un
 * lienzo diminuto, una vez por foto.
 *
 * También lo usa el panel, para enseñar cada foto como la verá el cliente.
 */

import { borderSummary } from "../../lib/border-color.js";
import { buildPhotoExtension } from "../../lib/photo-extension.js";
import { squareExtensionSize } from "../../lib/photo-fit.js";

/** Lado del lienzo donde se mira el borde. */
const SAMPLE = 24;

/** Calidad de la imagen de prolongación (WebP): es un fondo borroso, no hace falta más. */
const EXTENSION_QUALITY = 0.9;

/**
 * El recuadro de una foto: el elemento que la contiene directamente y que, si
 * la foto va a sangre, se pinta con la prolongación de sus bordes.
 */
const FRAME_SELECTOR = "[data-photo-frame]";

/**
 * Tratamiento de una foto.
 * @typedef {Object} PhotoLook
 * @property {boolean} bleed             true: tiene fondo propio y va a sangre.
 * @property {string} color              Color medio de su borde ("#rrggbb"); "" en un recorte.
 * @property {string | null} extension   Valor CSS `url("data:…")` con la prolongación de sus bordes.
 * @property {string} squareSize         `background-size` de esa prolongación en una caja cuadrada ("300% 178%").
 */

/** @type {PhotoLook} */
const CUTOUT = Object.freeze({ bleed: false, color: "", extension: null, squareSize: "" });

/** Resultado por foto (una misma foto aparece en tarjeta, ficha y lista). */
/** @type {Map<string, PhotoLook>} */
const cache = new Map();

/**
 * Decide el tratamiento de una foto ya cargada.
 * @param {HTMLImageElement} image
 * @returns {PhotoLook}
 */
function lookOf(image) {
  const known = cache.get(image.currentSrc);
  if (known !== undefined) {
    return known;
  }

  /** @type {PhotoLook} */
  let look = CUTOUT;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE;
    canvas.height = SAMPLE;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (context !== null) {
      // Se estira al cuadrado (la proporción no importa aquí): el borde de la foto queda en el borde del lienzo.
      context.drawImage(image, 0, 0, SAMPLE, SAMPLE);
      const border = borderSummary(context.getImageData(0, 0, SAMPLE, SAMPLE).data, SAMPLE, SAMPLE);
      if (border !== null && border.opaque) {
        const extension = buildPhotoExtension(image, image.naturalWidth, image.naturalHeight, border.color);
        const size = squareExtensionSize(image.naturalWidth, image.naturalHeight);
        look = {
          bleed: true,
          color: border.color,
          extension: extension === null ? null : `url("${extension.canvas.toDataURL("image/webp", EXTENSION_QUALITY)}")`,
          squareSize: `${size.width.toFixed(2)}% ${size.height.toFixed(2)}%`,
        };
      }
    }
  } catch {
    // Una foto de otro origen no se puede leer: se trata como recorte.
    look = CUTOUT;
  }

  cache.set(image.currentSrc, look);
  return look;
}

/**
 * Marca (o desmarca) un elemento como «a sangre», con el color de la foto.
 * @param {HTMLElement} node
 * @param {PhotoLook} look
 * @returns {void}
 */
function markBleed(node, look) {
  if (look.bleed) {
    node.dataset.photoBleed = "true";
    node.style.setProperty("--photo-bg", look.color);
  } else {
    delete node.dataset.photoBleed;
    node.style.removeProperty("--photo-bg");
  }
}

/**
 * Deja en la propia foto su prolongación, lista para usarse como fondo cuando
 * la foto no tiene recuadro propio y su caja es cuadrada (las «estampas» del
 * buscador y del escaparate). Dónde se usa lo decide la hoja de estilos.
 * @param {HTMLImageElement} image
 * @param {PhotoLook} look
 * @returns {void}
 */
function markOwnExtension(image, look) {
  if (look.bleed && look.extension !== null) {
    image.style.setProperty("--photo-ext", look.extension);
    image.style.setProperty("--photo-ext-size", look.squareSize);
  } else {
    image.style.removeProperty("--photo-ext");
    image.style.removeProperty("--photo-ext-size");
  }
}

/**
 * Marca (o desmarca) el recuadro que lleva la prolongación de los bordes.
 * @param {HTMLElement} frame
 * @param {PhotoLook} look
 * @returns {void}
 */
function markBacking(frame, look) {
  if (look.bleed) {
    frame.dataset.photoBacking = "true";
    frame.style.setProperty("--photo-bg", look.color);
    frame.style.setProperty("--photo-ext", look.extension ?? "none");
  } else {
    delete frame.dataset.photoBacking;
    frame.style.removeProperty("--photo-bg");
    frame.style.removeProperty("--photo-ext");
  }
}

/**
 * Aplica el tratamiento a la foto y, si le corresponde, a su recuadro.
 * @param {HTMLImageElement} image
 * @param {boolean} paintsFrame  false para una foto secundaria (la que aparece al pasar el cursor).
 * @returns {void}
 */
function apply(image, paintsFrame) {
  if (image.naturalWidth === 0) {
    return;
  }
  const look = lookOf(image);
  markBleed(image, look);
  markOwnExtension(image, look);
  if (!paintsFrame) {
    return;
  }

  const frame = image.parentElement;
  if (frame !== null && frame.matches(FRAME_SELECTOR)) {
    markBacking(frame, look);
  }
}

/**
 * Vigila una foto: al cargar (o al cambiar de foto), aplica su tratamiento.
 *
 * El recuadro lo decide su foto principal. Una foto secundaria superpuesta
 * (la segunda foto de la tarjeta) solo se marca a sí misma: si también tocara
 * el recuadro, al pasar el cursor este cambiaría y no volvería.
 * @param {HTMLImageElement} image
 * @param {{ paintsFrame?: boolean }} [options]
 * @returns {void}
 */
export function watchPhotoBackdrop(image, options = {}) {
  const paintsFrame = options.paintsFrame !== false;
  image.addEventListener("load", () => apply(image, paintsFrame));
  if (image.complete) {
    apply(image, paintsFrame);
  }
}
