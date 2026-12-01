// @ts-check

/**
 * @file Recarga única del panel cuando el código de la tienda se actualiza.
 * Responsabilidad única: escuchar el aviso del service worker nuevo y recargar
 * el panel una vez, salvo que haya trabajo sin publicar.
 *
 * Por qué hace falta: justo después de publicar una versión nueva del
 * programa, la primera vez que se abre el panel todavía manda el service
 * worker de la versión anterior, que entrega el panel nuevo con los módulos
 * que comparte con la tienda en su versión guardada (vieja). Con esa mezcla el
 * panel puede no arrancar. El service worker nuevo avisa al activarse (sw.js),
 * y recargar entonces deja todo en la versión nueva. A partir de ahí el
 * service worker ya no guarda nada de lo que pide el panel.
 *
 * Es un script clásico en <head>, como js/update-boot.js en la tienda: así ya
 * está escuchando aunque los módulos del panel no lleguen a arrancar. Vive en
 * js/admin/ porque esa carpeta nunca se sirve desde la caché.
 */
(function reloadPanelWhenUpdated() {
  if (!("serviceWorker" in navigator)) {
    return;
  }

  /** El mismo texto que envía sw.js. */
  const UPDATED_MESSAGE = "nua:actualizada";

  /**
   * ¿Se perdería algo al recargar?
   *
   * No, si el panel no llegó a arrancar. Sí, si hay cambios sin publicar, un
   * guardado en curso, un diálogo abierto o alguien escribiendo.
   * @returns {boolean}
   */
  function hasWorkInProgress() {
    const started = document.documentElement.dataset.ready === "true";
    if (!started) {
      return false;
    }
    const status = document.querySelector("[data-save-status]");
    const saved = status instanceof HTMLElement && status.dataset.state === "clean";
    if (!saved) {
      return true;
    }
    if (document.querySelector("dialog[open]") !== null) {
      return true;
    }
    const active = document.activeElement;
    return active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement;
  }

  let reloaded = false;
  navigator.serviceWorker.addEventListener("message", (event) => {
    const data = /** @type {unknown} */ (event.data);
    const isUpdate = typeof data === "object" && data !== null && /** @type {{ type?: unknown }} */ (data).type === UPDATED_MESSAGE;
    // Con trabajo a medias no se toca nada: el panel ya funciona y la versión nueva llega en la siguiente carga.
    if (!isUpdate || reloaded || hasWorkInProgress()) {
      return;
    }
    reloaded = true;
    location.reload();
  });
})();
