// @ts-check

/**
 * @file Imagen de producto.
 * Responsabilidad única: crear un <img> de producto con las buenas prácticas de
 * rendimiento (tamaño reservado, carga diferida, decodificación asíncrona) y un
 * respaldo visible si el archivo falta.
 *
 * Se declaran siempre 1:1 y el navegador reserva el hueco antes de descargarlas
 * (sin saltos de diseño). Una foto nunca se recorta: si trae fondo propio
 * (afiche, foto de estudio) ocupa todo su recuadro y lo que sobre se pinta con
 * la prolongación de sus bordes (photo-backdrop.js). Si su nombre ya lo dice
 * (js/domain/photo-name.js), sale marcada desde el principio, igual que la
 * escribe el servidor.
 */

import { namedWithOwnBackground } from "../../domain/photo-name.js";
import { el } from "../../lib/dom.js";
import { watchPhotoBackdrop } from "./photo-backdrop.js";

/**
 * @typedef {Object} ImageOptions
 * @property {string} [alt]          Vacío = decorativa (el nombre ya está en el texto).
 * @property {number} [size]         Tamaño intrínseco declarado, en px.
 * @property {boolean} [eager]       true para la imagen principal visible al cargar.
 * @property {string} [className]
 * @property {boolean} [secondary]   true para una foto superpuesta a la principal: no decide el fondo del recuadro.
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
      // Prioridad alta solo para la foto principal visible; la superpuesta no compite con ella.
      fetchpriority: eager && options.secondary !== true ? "high" : false,
      draggable: "false",
    },
    // Marcada antes de cargar: ocupa su recuadro desde el primer pintado (el servidor escribe lo mismo).
    dataset: namedWithOwnBackground(src) ? { photoBleed: "true" } : {},
  });

  // Si la imagen no existe, se marca y el CSS muestra un recuadro neutro en vez
  // del icono roto del navegador.
  image.addEventListener("error", () => {
    image.dataset.broken = "true";
  }, { once: true });
  watchPhotoBackdrop(image, { paintsFrame: options.secondary !== true });

  return image;
}
