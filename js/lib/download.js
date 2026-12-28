// @ts-check

/**
 * @file Descarga de un archivo generado en el navegador.
 * Responsabilidad única: entregar al usuario un Blob como archivo con nombre,
 * sin pasar por ningún servidor.
 */

/** Tiempo que se mantiene viva la dirección temporal del archivo: lo que tarda el navegador en empezar a guardarlo. */
const RELEASE_AFTER_MS = 10000;

/**
 * @param {Blob} blob
 * @param {string} filename
 * @returns {void}
 */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), RELEASE_AFTER_MS);
}
