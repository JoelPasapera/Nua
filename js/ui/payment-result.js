// @ts-check

/**
 * @file Resultado del pago en línea.
 * Responsabilidad única: cuando el cliente vuelve de Mercado Pago, confirmar el
 * pago con el servidor y mostrarle qué pasó, con el siguiente paso: enviar el
 * pedido por WhatsApp (con el número de operación) o intentarlo de nuevo.
 */

import { el } from "../lib/dom.js";
import { formatMoney } from "../lib/format.js";
import { cleanReturnUrl, readPaymentReturn } from "../domain/payment-return.js";
import { formatListText } from "../domain/order-list.js";
import { buildWhatsAppUrl } from "../domain/whatsapp.js";
import { PaymentApiError, fetchPaymentStatus } from "../data/payments-api.js";
import { closeDialog, openDialog, wireDialogDismiss } from "./components/dialog.js";

/** @typedef {import("../state/context.js").AppContext} AppContext */
/** @typedef {import("../data/payments-api.js").PaymentStatus} PaymentStatus */

const STORE_NAME = "Núa";

/**
 * @typedef {Object} ResultView
 * @property {"ok" | "wait" | "bad"} tone
 * @property {string} title
 * @property {string} message
 */

/**
 * Qué decir según el estado que devuelve Mercado Pago.
 * @param {PaymentStatus} payment
 * @returns {ResultView}
 */
function describe(payment) {
  if (payment.status === "approved") {
    return { tone: "ok", title: "¡Pago aprobado!", message: "Envíanos el pedido por WhatsApp para coordinar la entrega. Ya incluye tu número de operación." };
  }
  if (payment.status === "pending" || payment.status === "in_process") {
    return { tone: "wait", title: "Tu pago está pendiente", message: "Mercado Pago aún lo está procesando (o falta pagarlo en un agente). Envíanos el pedido y te confirmamos cuando se acredite." };
  }
  return { tone: "bad", title: "El pago no se completó", message: "No se hizo ningún cobro. Puedes intentarlo otra vez o enviar el pedido por WhatsApp y pagar de otra forma." };
}

/**
 * @param {AppContext} ctx
 * @param {() => void} openList  Abre «Mi lista».
 * @returns {void}
 */
export function initPaymentResult(ctx, openList) {
  const back = readPaymentReturn(location.search);
  if (back === null) {
    return;
  }
  // Se limpia la dirección enseguida: recargar o compartir no debe repetir el aviso.
  history.replaceState(history.state, "", cleanReturnUrl(location.href));

  const content = el("div", { className: "payment-result__content", attrs: { "aria-live": "polite" } }, [
    el("p", { className: "payment-result__message", text: "Confirmando tu pago con Mercado Pago…" }),
  ]);
  const dialog = el("dialog", { className: "dialog payment-result", attrs: { "aria-labelledby": "payment-title" } }, [
    el("div", { className: "payment-result__body" }, [
      el("header", { className: "yape__head" }, [
        el("h2", { className: "yape__title", text: "Tu pago", attrs: { id: "payment-title" } }),
        el("button", { className: "icon-button", text: "×", attrs: { type: "button", "aria-label": "Cerrar" }, dataset: { dialogClose: "" } }),
      ]),
      content,
    ]),
  ]);
  wireDialogDismiss(dialog);
  document.body.appendChild(dialog);
  openDialog(dialog);

  const title = /** @type {HTMLElement} */ (dialog.querySelector("#payment-title"));

  /**
   * @param {ResultView} view
   * @param {(HTMLElement | null)[]} extra
   */
  function show(view, extra) {
    title.textContent = view.title;
    dialog.dataset.tone = view.tone;
    content.replaceChildren(el("p", { className: "payment-result__message", text: view.message }), ...extra.filter((node) => node !== null));
  }

  const retry = () => el("button", {
    className: "button button--ghost button--large",
    text: "Volver a mi lista",
    attrs: { type: "button" },
    on: { click: () => { closeDialog(dialog); openList(); } },
  });

  if (back.paymentId === null) {
    show({ tone: "bad", title: "El pago no se completó", message: "Volviste sin pagar. Tu lista sigue guardada." }, [retry()]);
    return;
  }

  void fetchPaymentStatus(back.paymentId)
    .then((payment) => {
      const view = describe(payment);
      const lines = ctx.selectors.resolvedCart(ctx.store.getState());
      const paid = payment.status === "approved" || payment.status === "pending" || payment.status === "in_process";

      const details = el("dl", { className: "yape__data" }, [
        el("dt", { text: "Monto" }),
        el("dd", { className: "mono", text: formatMoney(payment.amountCents) }),
        el("dt", { text: "Operación" }),
        el("dd", { className: "mono", text: payment.id }),
        payment.reference === "" ? null : el("dt", { text: "Pedido" }),
        payment.reference === "" ? null : el("dd", { className: "mono", text: payment.reference }),
      ]);

      const note = paid
        ? { method: /** @type {const} */ ("Mercado Pago"), status: payment.status === "approved" ? /** @type {const} */ ("approved") : /** @type {const} */ ("pending"), operation: payment.id, reference: payment.reference, amountCents: payment.amountCents }
        : null;
      const whatsapp = lines.length === 0 ? null : el("a", {
        className: "button button--large button--whatsapp",
        text: "Enviar pedido por WhatsApp",
        attrs: { href: buildWhatsAppUrl(ctx.settings.whatsapp, formatListText(lines, STORE_NAME, new Date(), note)), target: "_blank", rel: "noopener" },
      });
      const clear = payment.status === "approved" && lines.length > 0
        ? el("button", {
          className: "link-button",
          text: "Ya lo envié: vaciar mi lista",
          attrs: { type: "button" },
          on: { click: () => { ctx.actions.clearCart(); closeDialog(dialog); } },
        })
        : null;

      show(view, [paid ? details : null, whatsapp, paid ? clear : retry()]);
    })
    .catch((error) => {
      const message = error instanceof PaymentApiError ? error.message : "No pudimos confirmar tu pago. Revisa tu correo de Mercado Pago o escríbenos.";
      show({ tone: "wait", title: "No pudimos confirmar el pago", message }, [retry()]);
    });
}
