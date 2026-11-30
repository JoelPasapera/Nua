// @ts-check

/**
 * @file Imagen de producto.
 * Responsabilidad única: crear un <img> de producto con las buenas prácticas de
 * rendimiento (tamaño reservado, carga diferida, decodificación asíncrona) y un
 * respaldo visible si el archivo falta.
 *
 * Se declaran siempre 1:1 y el navegador reserva el hueco antes de descargarlas
 * (sin saltos de diseño). Una foto no cuadrada o con fondo propio se muestra
 * entera, y si su fondo es liso el recuadro toma ese color (photo-backdrop.js).
 */

import { el } from "../../lib/dom.js";
import { watchPhotoBackdrop } from "./photo-backdrop.js";

/**
 * @typedef {Object} ImageOptions
 * @property {string} [alt]          Vacío = decorativa (el nombre ya está en el texto).
 * @property {number} [size]         Tamaño intrínseco declarado, en px.
 * @property {boolean} [eager]       true para la imagen principal visible al cargar.
 * @property {string} [className]
 */

/**
 * @param {string} src
 * @param {ImageOptions} [options]
 * @returns {HTMLImageElement}
 */
export function createProductImage(src, options = {}) {
  const size = options.size ?? 360;
  const eager = options.eager === true;

  const image = el("img", {
    className: options.className ?? "product-img",
    attrs: {
      src,
      alt: options.alt ?? "",
      width: size,
      height: size,
      loading: eager ? "eager" : "lazy",
      decoding: "async",
      fetchpriority: eager ? "high" : false,
      draggable: "false",
    },
  });

  // Si la imagen no existe, se marca y el CSS muestra un recuadro neutro en vez
  // del icono roto del navegador.
  image.addEventListener("error", () => {
    image.dataset.broken = "true";
  }, { once: true });
  watchPhotoBackdrop(image);

  return image;
}
