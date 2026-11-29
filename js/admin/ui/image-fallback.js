// @ts-check

/**
 * @file Respaldo para fotos recién publicadas.
 * Responsabilidad única: si una foto del panel no carga desde el sitio (porque
 * GitHub Pages aún no terminó de actualizarse), pedirla directo al repositorio.
 *
 * Se usa raw.githubusercontent.com, que sirve los archivos de la rama al
 * instante. Funciona con repositorios públicos, que es lo normal en GitHub
 * Pages gratuito; en uno privado simplemente no hay respaldo.
 */

/** @typedef {import("../github/github-config.js").GitHubConfig} GitHubConfig */

/** Solo las fotos de productos se buscan en el repositorio. */
const PRODUCT_IMAGES = "assets/productos/";

/**
 * @param {GitHubConfig | null} config
 * @returns {void}
 */
export function initImageFallback(config) {
  if (config === null) {
    return;
  }
  const base = `https://raw.githubusercontent.com/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/${encodeURIComponent(config.branch)}/`;

  // Los errores de carga de <img> no burbujean: se escuchan en fase de captura.
  document.addEventListener("error", (event) => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement) || image.dataset.fallbackTried === "true") {
      return;
    }
    const path = image.getAttribute("src") ?? "";
    if (!path.startsWith(PRODUCT_IMAGES)) {
      return;
    }
    // Se marca antes de cambiar la fuente para no entrar en un bucle si también falla.
    image.dataset.fallbackTried = "true";
    image.src = base + path.split("/").map(encodeURIComponent).join("/");
  }, true);
}
