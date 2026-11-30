// @ts-check

/**
 * @file «Pagar en línea» (Mercado Pago).
 * Responsabilidad única: al pulsar el botón, pedir al servidor la dirección de
 * pago con la lista actual y llevar al cliente a Mercado Pago.
 *
 * El cobro usa el mismo código de pedido que la lista (el que va en el mensaje
 * de WhatsApp y en la cotización), y se recuerda con su total: al volver, la
 * tienda comprueba que el pago corresponde a ese pedido (payment-result.js).
 */

import { PaymentApiError, createCheckout } from "../data/payments-api.js";
import { adoptReference, referenceForList, rememberCheckout } from "../data/order-session.js";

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
    const cart = ctx.store.getState().cart;
    // Se propone el código de la lista: si ya se envió por WhatsApp, el cobro es de ese mismo pedido.
    const { checkoutUrl, reference, totalCents } = await createCheckout(cart, referenceForList(cart));
    // El servidor decide el código definitivo (otro, si aquel ya era de un pedido cerrado).
    adoptReference(cart, reference);
    // Al volver se comprueba que el pago sea de este pedido y por este total.
    rememberCheckout({ reference, totalCents });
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
