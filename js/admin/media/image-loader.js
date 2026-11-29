// @ts-check

/**
 * @file Carga de imágenes para dibujar en canvas.
 * Responsabilidad única: obtener cualquier imagen del proyecto como
 * ImageBitmap, venga de una foto recién subida (aún sin publicar), del sitio
 * o, si el sitio todavía no la tiene, directo del repositorio de GitHub.
 */

import { displayUrl } from "../image-store.js";

/** @typedef {import("../github/github-client.js").GitHubClient} GitHubClient */

/** Repositorio de respaldo para fotos publicadas que el sitio aún no despliega. */
/** @type {GitHubClient | null} */
let remote = null;

/** Las imágenes ya cargadas no se vuelven a descargar en la misma sesión. */
/** @type {Map<string, Promise<ImageBitmap>>} */
const cache = new Map();

/**
 * @param {GitHubClient | null} client
 * @returns {void}
 */
export function setRemoteImageSource(client) {
  remote = client;
}

/**
 * @param {string} path  Ruta del proyecto ("assets/productos/x/a.webp").
 * @returns {Promise<ImageBitmap>}
 */
async function fetchBitmap(path) {
  try {
    const response = await fetch(displayUrl(path));
    if (response.ok) {
      return await createImageBitmap(await response.blob());
    }
  } catch {
    // Se intenta con el repositorio.
  }
  if (remote !== null) {
    return createImageBitmap(await remote.downloadFile(path));
  }
  throw new Error(`No se pudo cargar la imagen ${path}.`);
}

/**
 * @param {string} path
 * @returns {Promise<ImageBitmap>}
 */
export function loadBitmap(path) {
  let pending = cache.get(path);
  if (pending === undefined) {
    pending = fetchBitmap(path);
    // Un fallo no se guarda: el siguiente intento vuelve a probar.
    pending.catch(() => cache.delete(path));
    cache.set(path, pending);
  }
  return pending;
}

/**
 * Carga un SVG del sitio (el logotipo) como imagen dibujable.
 * @param {string} url
 * @param {number} width  Ancho al que se rasteriza.
 * @returns {Promise<ImageBitmap>}
 */
export async function loadSvg(url, width) {
  const image = new Image();
  image.decoding = "async";
  image.src = url;
  await image.decode();
  const height = Math.round((image.naturalHeight / image.naturalWidth) * width);
  return createImageBitmap(image, { resizeWidth: width, resizeHeight: height, resizeQuality: "high" });
}
