// @ts-check

/**
 * @file Cliente del worker de imágenes.
 * Responsabilidad única: pedir al worker que optimice una foto y devolver una
 * promesa con la versión grande y la miniatura.
 *
 * Se evaluó WebAssembly para codificar: el navegador ya trae un codificador WebP
 * nativo (convertToBlob), más rápido que cualquier versión en WASM y sin peso
 * extra que descargar.
 */

/**
 * Tamaños que guarda el panel de cada foto (lado mayor, en píxeles):
 *   - miniatura: la de las tarjetas. En un teléfono la tarjeta mide unos 175 px
 *     y la pantalla triplica los píxeles: 480 la deja nítida sin pesar de más;
 *   - ficha: la foto grande del producto;
 *   - zoom: la que se descarga solo cuando alguien amplía la foto, para leer la
 *     letra pequeña de un afiche. Nunca se agranda una foto: si el original no
 *     trae más detalle que la de la ficha, no se guarda.
 */
export const THUMB_SIZE = 480;
export const FULL_SIZE = 800;
export const ZOOM_SIZE = 1600;
const QUALITY = 0.82;

/** Fotos más grandes se rechazan para no colgar el teléfono al decodificarlas. */
const MAX_FILE_BYTES = 30 * 1024 * 1024;

/** @typedef {import("./media/photo-advice.js").PhotoFacts} PhotoFacts */

/**
 * @typedef {Object} ProcessedImage
 * @property {Blob} full
 * @property {Blob} thumb
 * @property {Blob | null} zoom   Versión para ampliar; null si el original no da para más que la de la ficha.
 * @property {string} extension  "webp" o, si el navegador no codifica WebP, "png".
 * @property {PhotoFacts} source  Cómo era la foto original (medidas y si trae fondo propio).
 */

/** @type {Worker | null} */
let worker = null;
let nextId = 1;

/** @type {Map<number, { resolve: (value: ProcessedImage) => void, reject: (reason: Error) => void }>} */
const pending = new Map();

/**
 * @returns {Worker}
 */
function getWorker() {
  if (worker !== null) {
    return worker;
  }
  worker = new Worker(new URL("./image-worker.js", import.meta.url), { type: "module" });
  worker.addEventListener("message", (event) => {
    const { id, ok, outputs, source, message } = event.data;
    const request = pending.get(id);
    if (request === undefined) {
      return;
    }
    pending.delete(id);

    if (!ok) {
      request.reject(new Error(message));
      return;
    }
    /** @type {Array<{ size: number, blob: Blob, width: number, height: number }>} */
    const list = outputs;
    const full = list.find((output) => output.size === FULL_SIZE);
    const thumb = list.find((output) => output.size === THUMB_SIZE);
    const zoom = list.find((output) => output.size === ZOOM_SIZE);
    if (full === undefined || thumb === undefined) {
      request.reject(new Error("El procesado no devolvió todos los tamaños."));
      return;
    }
    // Safari no codifica WebP y devuelve PNG: la extensión sigue al formato real.
    const extension = full.blob.type === "image/webp" ? "webp" : "png";
    request.resolve({
      full: full.blob,
      thumb: thumb.blob,
      zoom: zoom !== undefined && addsDetail(zoom, full) ? zoom.blob : null,
      extension,
      source,
    });
  });
  return worker;
}

/**
 * ¿La versión para ampliar trae más píxeles que la de la ficha? El worker nunca
 * agranda una foto, así que de un original pequeño salen las dos iguales.
 * @param {{ width: number, height: number }} zoom
 * @param {{ width: number, height: number }} full
 * @returns {boolean}
 */
export function addsDetail(zoom, full) {
  return Math.max(zoom.width, zoom.height) > Math.max(full.width, full.height);
}

/**
 * Optimiza una foto subida por la persona.
 * @param {File} file
 * @returns {Promise<ProcessedImage>}
 * @throws {Error} con un mensaje para mostrar si el archivo no sirve.
 */
export function processImage(file) {
  if (!file.type.startsWith("image/")) {
    return Promise.reject(new Error(`«${file.name}» no es una imagen.`));
  }
  if (file.size > MAX_FILE_BYTES) {
    return Promise.reject(new Error(`«${file.name}» pesa más de 30 MB. Usa una foto más liviana.`));
  }

  const id = nextId;
  nextId += 1;

  return new Promise((resolve, reject) => {
    pending.set(id, {
      resolve,
      reject: (error) => reject(new Error(`No se pudo leer «${file.name}». Prueba con JPG, PNG o WebP. (${error.message})`)),
    });
    getWorker().postMessage({ id, file, sizes: [FULL_SIZE, THUMB_SIZE, ZOOM_SIZE], quality: QUALITY });
  });
}
