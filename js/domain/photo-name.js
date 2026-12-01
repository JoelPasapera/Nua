// @ts-check

/**
 * @file El nombre de una foto dice cómo se muestra.
 * Responsabilidad única: la convención de nombres que marca una foto «con
 * fondo propio» (afiche, foto de estudio), para saber que va a sangre sin
 * tener que descargarla ni mirarla.
 *
 * El panel la aplica al guardar una foto: "k3x9.fondo.webp" (y su miniatura,
 * "k3x9.fondo-min.webp"). El servidor y la tienda la leen para pintar la foto
 * ocupando su recuadro desde el primer momento, antes incluso de que cargue el
 * JavaScript; sin ella, la foto se vería un instante como un recorte —pequeña,
 * sobre el papel— y luego cambiaría.
 *
 * Una foto sin la marca (las subidas antes de existir la convención, o
 * copiadas a mano) se reconoce igual al cargar, mirando su borde
 * (js/ui/components/photo-backdrop.js): la marca solo adelanta la decisión.
 */

/** Marca en el nombre del archivo, justo antes de la extensión (o de "-min" y "-max"). */
export const OWN_BACKGROUND_MARK = ".fondo";

/** "….fondo.webp", "….fondo-min.webp" o "….fondo-max.webp", con cualquier extensión. */
const MARKED_NAME = /\.fondo(?:-min|-max)?\.[a-z0-9]+$/i;

/** La extensión del archivo, con su punto: lo último del nombre. */
const EXTENSION = /(\.[a-z0-9]+)$/i;

/**
 * ¿El nombre dice que la foto trae fondo propio?
 * @param {string} path  Ruta o URL de la foto, o de su miniatura.
 * @returns {boolean}
 */
export function namedWithOwnBackground(path) {
  // Una URL puede traer consulta o fragmento detrás del nombre.
  const name = path.split(/[?#]/)[0];
  return MARKED_NAME.test(name);
}

/**
 * Ruta de la versión grande de una foto, la que se usa al ampliarla:
 * "a/k3x9.webp" → "a/k3x9-max.webp".
 *
 * El panel la guarda junto a la foto cuando el original trae más detalle que
 * la foto de la ficha. No todas las fotos la tienen (las subidas antes, o las
 * pequeñas): quien la pide debe estar preparado para que no exista.
 * @param {string} path  Ruta de la foto de la ficha.
 * @returns {string}
 */
export function zoomPathOf(path) {
  return path.replace(EXTENSION, "-max$1");
}

/**
 * Nombre de archivo para una foto nueva.
 * @param {string} base            Nombre sin extensión ("k3x9").
 * @param {string} extension       "webp", "png"…
 * @param {boolean} ownBackground  true si la foto trae fondo propio.
 * @returns {string} "k3x9.fondo.webp" o "k3x9.webp".
 */
export function photoFileName(base, extension, ownBackground) {
  const mark = ownBackground ? OWN_BACKGROUND_MARK : "";
  return `${base}${mark}.${extension}`;
}
