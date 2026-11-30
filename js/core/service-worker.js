// @ts-check

/**
 * @file Registro del service worker.
 * Responsabilidad única: activar el funcionamiento sin conexión cuando el
 * navegador lo permite. Si falla, la tienda sigue funcionando con red.
 * (La recarga cuando se actualiza el código está en js/update-boot.js.)
 */

/**
 * @returns {void}
 */
export function registerServiceWorker() {
  const supported = "serviceWorker" in navigator;
  const servedOverHttp = location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";

  if (!supported || !servedOverHttp) {
    return;
  }

  // Tras la carga, para no competir con las descargas de la primera visita.
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch((error) => {
      console.warn("[sin conexión] No se pudo registrar el service worker:", error);
    });
  }, { once: true });
}
