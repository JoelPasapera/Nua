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
  window.addEventListener("offline", () => {
    document.documentElement.dataset.offline = "true";
    ctx.toast.show("Sin conexión. Puedes seguir viendo el catálogo y llenar tu carrito; para confirmar el pedido necesitarás internet.", {
      tone: "warning",
      durationMs: 7000,
    });
  });

  window.addEventListener("online", () => {
    delete document.documentElement.dataset.offline;
    ctx.toast.show("Conexión recuperada.", { tone: "success" });
  });
}
