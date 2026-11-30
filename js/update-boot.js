// @ts-check

/**
 * @file Recarga única cuando el código de la tienda se actualiza.
 * Responsabilidad única: escuchar el aviso del service worker nuevo y recargar
 * la página una vez, salvo que la persona esté en medio de algo.
 *
 * Por qué hace falta: tras publicar código nuevo, la primera visita todavía la
 * atiende el service worker anterior, que entrega el HTML nuevo (siempre se
 * pide a la red) con los módulos de JavaScript viejos que tenía guardados. Esa
 * mezcla puede fallar o dibujar algo dos veces. El service worker nuevo avisa
 * al activarse (sw.js), y recargar entonces deja todo en la versión nueva.
 *
 * Es un script clásico en <head>, como theme-boot.js: así ya está escuchando
 * antes de que carguen los módulos, incluso si estos fallan. El navegador
 * guarda los mensajes del service worker hasta que la página termina de
 * leerse, de modo que el aviso no se pierde aunque llegue muy pronto.
 */
(function reloadWhenUpdated() {
  if (!("serviceWorker" in navigator)) {
    return;
  }

  /** El mismo texto que envía sw.js. */
  const UPDATED_MESSAGE = "nua:actualizada";

  /**
   * Marca (en index.html) de un diálogo que la tienda vuelve a abrir sola a
   * partir de la dirección: la ficha de producto de un enlace /p/….
   */
  const REOPENS_FROM_URL = "data-reopens-from-url";

  /** ¿Tocó ya algo la persona en esta página? (clic, toque, tecla o rueda) */
  let interacted = false;
  for (const type of ["pointerdown", "touchstart", "keydown", "wheel"]) {
    window.addEventListener(type, () => {
      interacted = true;
    }, { capture: true, once: true, passive: true });
  }

  /**
   * ¿Interrumpiría una recarga lo que la persona está haciendo?
   *
   * Sí, si está escribiendo en un campo o tiene un diálogo abierto (su lista,
   * el Yape, el resultado de un pago): al recargar se cerraría.
   * La excepción es la ficha que se abrió sola al llegar por un enlace de
   * producto: mientras la persona no haya tocado nada, tras recargar la página
   * queda exactamente igual, así que no se pierde nada. Es el caso más común
   * justo después de publicar una versión nueva, porque los productos se
   * comparten con su enlace.
   * @returns {boolean}
   */
  function isBusy() {
    const active = document.activeElement;
    if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement) {
      return true;
    }
    for (const dialog of document.querySelectorAll("dialog[open]")) {
      const reopensUntouched = dialog.hasAttribute(REOPENS_FROM_URL) && !interacted;
      if (!reopensUntouched) {
        return true;
      }
    }
    return false;
  }

  let reloaded = false;
  navigator.serviceWorker.addEventListener("message", (event) => {
    const data = /** @type {unknown} */ (event.data);
    const isUpdate = typeof data === "object" && data !== null && /** @type {{ type?: unknown }} */ (data).type === UPDATED_MESSAGE;
    // Si la persona está ocupada, la tienda ya funciona: la versión nueva llega sola en la siguiente carga.
    if (!isUpdate || reloaded || isBusy()) {
      return;
    }
    reloaded = true;
    location.reload();
  });
})();
