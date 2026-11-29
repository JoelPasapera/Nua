// @ts-check

/**
 * @file Respaldo para fotos recién publicadas.
 * Responsabilidad única: si una foto del panel no carga desde el sitio (porque
 * Cloudflare o GitHub Pages aún no terminaron de desplegar), pedirla directo
 * al repositorio y mostrarla.
 *
 * Se descarga con la API de GitHub y la clave del panel, así que funciona
 * igual con repositorios públicos y privados.
 */

/** @typedef {import("../github/github-client.js").GitHubClient} GitHubClient */

/** Solo las imágenes del proyecto (fotos de productos, QR de Yape) se buscan en el repositorio. */
const PROJECT_IMAGES = "assets/";

/**
 * @param {GitHubClient | null} client  Cliente sobre la rama principal, o null si no hay conexión.
 * @returns {void}
 */
export function initImageFallback(client) {
  if (client === null) {
    return;
  }

  // Los errores de carga de <img> no burbujean: se escuchan en fase de captura.
  document.addEventListener("error", (event) => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement) || image.dataset.fallbackTried === "true") {
      return;
    }
    const path = image.getAttribute("src") ?? "";
    if (!path.startsWith(PROJECT_IMAGES)) {
      return;
    }
    // Se marca antes de pedirla para no entrar en un bucle si también falla.
    image.dataset.fallbackTried = "true";
    void client.downloadFile(path)
      .then((blob) => {
        image.src = URL.createObjectURL(blob);
      })
      .catch(() => {
        // Si tampoco está en el repositorio, la foto se queda sin mostrar.
      });
  }, true);
}
