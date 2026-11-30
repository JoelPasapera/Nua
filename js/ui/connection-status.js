// @ts-check

/**
 * @file Aviso de conexión.
 * Responsabilidad única: avisar cuando se pierde o recupera la conexión, para
 * que la persona sepa que navega con el catálogo guardado.
 */

/**
 * @param {import("../state/context.js").AppContext} ctx
 * @returns {void}
 */
export function initConnectionStatus(ctx) {
  function announceOffline() {
    document.documentElement.dataset.offline = "true";
    ctx.toast.show("Sin conexión. Puedes seguir viendo el catálogo guardado y armar tu lista.", {
      tone: "warning",
      durationMs: 7000,
    });
  }

  window.addEventListener("offline", announceOffline);
  // Si la tienda se abrió ya sin conexión (desde la copia guardada), no habrá evento: se avisa al arrancar.
  if (navigator.onLine === false) {
    announceOffline();
  }

  window.addEventListener("online", () => {
    delete document.documentElement.dataset.offline;
    ctx.toast.show("Conexión recuperada.", { tone: "success" });
  });
}
