// @ts-check

/**
 * @file Registro del service worker.
 * Responsabilidad única: activar el funcionamiento sin conexión cuando el
 * navegador lo permite. Si falla, la tienda sigue funcionando con red.
 * (La recarga cuando se actualiza el código está en js/update-boot.js.)
 */

/**
 * Registra el service worker.
 * @returns {void}
 */
function register() {
  navigator.serviceWorker.register("sw.js").catch((error) => {
    console.warn("[sin conexión] No se pudo registrar el service worker:", error);
  });
}

/**
 * Activa el funcionamiento sin conexión.
 * @returns {void}
 */
export function registerServiceWorker() {
  const supported = "serviceWorker" in navigator;
  const servedOverHttp = location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";

  if (!supported || !servedOverHttp) {
    return;
  }

  // Se registra tras la carga, para no competir con las descargas de la primera
  // visita. La tienda arranca después del primer pintado (js/main.js), así que
  // la página puede haber terminado ya de cargar: en ese caso el aviso de
  // «load» no volverá a darse y hay que registrarlo ahora.
  if (document.readyState === "complete") {
    register();
    return;
  }
  window.addEventListener("load", register, { once: true });
}
