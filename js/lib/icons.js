// @ts-check

/**
 * @file Trazos de los iconos que se dibujan desde código.
 * Responsabilidad única: guardar una sola vez el dibujo de cada icono, para
 * que la tarjeta que crea el navegador y la que escribe el servidor usen el mismo.
 */

/** Subrayado a mano del titular de la portada: caja y trazo. */
export const SCRIBBLE_VIEWBOX = "0 0 300 20";
export const SCRIBBLE_PATH = "M2 14 C 60 4, 120 18, 180 9 S 270 6, 298 12";

/** Corazón de «favorito» (viewBox 0 0 24 24). */
export const HEART_PATH = "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z";

/* Iconos del visor de fotos (todos en viewBox 0 0 24 24, de trazo). */

/** Lupa con un «más»: ampliar la foto. */
export const ZOOM_PATH = "M10.5 17a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13Zm4.6-1.9L20 20M10.5 7.8v5.4M7.8 10.5h5.4";

/** Signo «más». */
export const PLUS_PATH = "M12 5v14M5 12h14";

/** Signo «menos». */
export const MINUS_PATH = "M5 12h14";

/** Aspa de cerrar. */
export const CLOSE_PATH = "M6 6l12 12M18 6 6 18";

/** Flecha hacia la izquierda (anterior). */
export const PREVIOUS_PATH = "M15 5l-7 7 7 7";

/** Flecha hacia la derecha (siguiente). */
export const NEXT_PATH = "M9 5l7 7-7 7";
