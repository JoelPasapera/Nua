// @ts-check

/**
 * @file Enlaces internos a /p/ y /c/ sin recargar la página.
 * Responsabilidad única: las tarjetas y el pie enlazan a direcciones reales
 * (/p/<producto>, /c/<categoría>) para que Google las encuentre y para que
 * «abrir en otra pestaña» funcione; un clic normal se convierte en navegación
 * interna por hash, que abre la ficha o filtra el catálogo al instante.
 */

import { pathToHash } from "../core/router.js";

/**
 * ¿Es un clic que el navegador debe atender por su cuenta (pestaña nueva, etc.)?
 * @param {MouseEvent} event
 * @returns {boolean}
 */
function isSpecialClick(event) {
  return event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented;
}

/**
 * Activa la captura de clics en todo el documento.
 * @returns {void}
 */
export function initInternalLinks() {
  document.addEventListener("click", (event) => {
    if (isSpecialClick(event) || !(event.target instanceof Element)) {
      return;
    }
    const anchor = event.target.closest("a[href]");
    if (!(anchor instanceof HTMLAnchorElement) || anchor.target === "_blank" || anchor.origin !== location.origin) {
      return;
    }
    const hash = pathToHash(anchor.pathname);
    if (hash === null) {
      return;
    }
    event.preventDefault();
    location.hash = hash;
    // Al elegir una categoría, se lleva la vista al catálogo filtrado.
    if (anchor.pathname.startsWith("/c/")) {
      document.querySelector(".catalog")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
}
