// @ts-check

/**
 * @file Fotos nuevas pendientes de guardar.
 * Responsabilidad única: guardar en memoria las fotos subidas que aún no están
 * en la carpeta del proyecto, y dar una URL para verlas mientras tanto.
 *
 * Convención de nombres: cada foto grande "x.webp" tiene su miniatura
 * "x-min.webp" al lado. Así el catálogo solo guarda la ruta grande y la
 * miniatura se deduce.
 */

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
 * Registra una foto nueva (grande y miniatura).
 * @param {string} path   Ruta de la foto grande.
 * @param {Blob} full
 * @param {Blob} thumb
 * @returns {void}
 */
export function addPendingImage(path, full, thumb) {
  files.set(path, full);
  files.set(thumbOf(path), thumb);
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
 * @param {ReadonlySet<string>} referenced  Rutas grandes y miniaturas en uso.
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

/**
 * @returns {number}
 */
export function pendingCount() {
  return files.size / 2;
}
