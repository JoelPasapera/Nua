// @ts-check

/**
 * @file «Pagar en línea» (Mercado Pago).
 * Responsabilidad única: al pulsar el botón, pedir al servidor la dirección de
 * pago con la lista actual y llevar al cliente a Mercado Pago.
 *
 * La lista se queda guardada en el navegador: al volver, sigue ahí para
 * enviarla por WhatsApp junto con la confirmación del pago.
 */

import { PaymentApiError, createCheckout } from "../data/payments-api.js";

/** @typedef {import("../state/context.js").AppContext} AppContext */

/**
 * @param {AppContext} ctx
 * @param {HTMLButtonElement} button
 * @returns {Promise<void>}
 */
export async function startOnlineCheckout(ctx, button) {
  const label = button.textContent ?? "";
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  button.textContent = "Abriendo Mercado Pago…";

  try {
    const { checkoutUrl } = await createCheckout(ctx.store.getState().cart);
    // assign (y no replace): con «Atrás» el cliente vuelve a su lista.
    location.assign(checkoutUrl);
  } catch (error) {
    const message = error instanceof PaymentApiError ? error.message : "No se pudo iniciar el pago. Inténtalo de nuevo.";
    ctx.toast.show(message, { tone: "warning", durationMs: 9000 });
    button.disabled = false;
    button.removeAttribute("aria-busy");
    button.textContent = label;
  }
}
