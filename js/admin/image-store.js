// @ts-check

/**
 * @file Fotos nuevas pendientes de guardar.
 * Responsabilidad única: guardar en memoria las fotos subidas que aún no están
 * en la carpeta del proyecto, y dar una URL para verlas mientras tanto.
 *
 * Convención de nombres: cada foto "x.webp" tiene su miniatura "x-min.webp"
 * al lado y, si el original daba para ello, su versión para ampliar
 * "x-max.webp". Así el catálogo solo guarda la ruta de la foto y las otras
 * dos se deducen.
 */

import { zoomPathOf } from "../domain/photo-name.js";

/** @type {Map<string, Blob>} */
const files = new Map();

/** @type {Map<string, string>} */
const objectUrls = new Map();

/**
 * Ruta de la miniatura de una foto: "a/b.webp" → "a/b-min.webp".
 * @param {string} path
 * @returns {string}
 */
export function thumbOf(path) {
  return path.replace(/(\.[a-z0-9]+)$/i, "-min$1");
}

/**
 * Ruta de la versión para ampliar: "a/b.webp" → "a/b-max.webp".
 * @param {string} path
 * @returns {string}
 */
export function zoomOf(path) {
  return zoomPathOf(path);
}

/**
 * Registra una foto nueva: la de la ficha, su miniatura y, si la hay, la
 * versión para ampliar.
 * @param {string} path   Ruta de la foto de la ficha.
 * @param {Blob} full
 * @param {Blob} thumb
 * @param {Blob | null} [zoom]
 * @returns {void}
 */
export function addPendingImage(path, full, thumb, zoom = null) {
  files.set(path, full);
  files.set(thumbOf(path), thumb);
  if (zoom !== null) {
    files.set(zoomOf(path), zoom);
  }
}

/**
 * URL para mostrar una foto: la del Blob si es nueva, o la ruta del proyecto.
 * @param {string} path
 * @returns {string}
 */
export function displayUrl(path) {
  const blob = files.get(path);
  if (blob === undefined) {
    return path;
  }
  let url = objectUrls.get(path);
  if (url === undefined) {
    url = URL.createObjectURL(blob);
    objectUrls.set(path, url);
  }
  return url;
}

/**
 * Foto nueva aún sin guardar, o undefined si ya está publicada.
 * @param {string} path
 * @returns {Blob | undefined}
 */
export function pendingBlob(path) {
  return files.get(path);
}

/**
 * Fotos pendientes que sigue usando el catálogo (las descartadas no se guardan).
 * @param {ReadonlySet<string>} referenced  Rutas en uso: fotos, miniaturas y versiones para ampliar.
 * @returns {Array<[string, Blob]>}
 */
export function pendingFilesIn(referenced) {
  return [...files.entries()].filter(([path]) => referenced.has(path));
}

/**
 * Tras guardar, las fotos ya están en la carpeta: se olvidan los Blobs.
 * @returns {void}
 */
export function clearPending() {
  for (const url of objectUrls.values()) {
    URL.revokeObjectURL(url);
  }
  objectUrls.clear();
  files.clear();
}
