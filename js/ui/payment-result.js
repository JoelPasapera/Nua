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
import { formatListText, formatPaidOrderText, formatPaymentOnlyText, summarizeList } from "../domain/order-list.js";
import { checkPayment } from "../domain/payment-check.js";
import { STORE_NAME } from "../domain/seo-text.js";
import { forgetCheckout, readCheckout } from "../data/order-session.js";
import { buildWhatsAppUrl } from "../domain/whatsapp.js";
import { PaymentApiError, fetchPaymentStatus } from "../data/payments-api.js";
import { closeDialog, openDialog, wireDialogDismiss } from "./components/dialog.js";

/** @typedef {import("../state/context.js").AppContext} AppContext */
/** @typedef {import("../data/payments-api.js").PaymentStatus} PaymentStatus */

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

  const saved = readCheckout();
  // El código del pedido: el que trae la dirección de regreso (sirve también si el
  // pago terminó en otro navegador) o, si falta, el del cobro abierto en este.
  const claimedReference = back.reference ?? saved?.reference ?? "";
  void fetchPaymentStatus(back.paymentId, claimedReference)
    .then((payment) => {
      const view = describe(payment);
      const lines = ctx.selectors.resolvedCart(ctx.store.getState());
      const paid = payment.status === "approved" || payment.status === "pending" || payment.status === "in_process";
      const order = payment.order ?? null;
      const check = checkPayment({ reference: payment.reference, amountCents: payment.amountCents, order }, saved, summarizeList(lines).total);

      const details = el("dl", { className: "yape__data" }, [
        el("dt", { text: "Monto" }),
        el("dd", { className: "mono", text: formatMoney(payment.amountCents) }),
        el("dt", { text: "Operación" }),
        el("dd", { className: "mono", text: payment.id }),
        payment.reference === "" ? null : el("dt", { text: "Pedido" }),
        payment.reference === "" ? null : el("dd", { className: "mono", text: payment.reference }),
      ]);
      const warning = paid && check.warning !== null
        ? el("p", { className: "payment-result__warning", attrs: { role: "alert" }, text: check.warning })
        : null;

      /** @type {import("../domain/order-list.js").OnlineNote} */
      const note = {
        method: "Mercado Pago",
        status: payment.status === "approved" ? "approved" : "pending",
        operation: payment.id,
        reference: payment.reference,
        amountCents: payment.amountCents,
      };
      // El mensaje cuenta lo que se pagó: los productos que registró el servidor,
      // la lista actual solo si suma exactamente lo pagado, o solo el pago.
      let text = formatPaymentOnlyText(note, STORE_NAME);
      if (check.itemsFrom === "server" && order !== null) {
        text = formatPaidOrderText(order.items, order.totalCents, note, STORE_NAME);
      } else if (check.itemsFrom === "cart" && lines.length > 0) {
        text = formatListText(lines, STORE_NAME, new Date(), note);
      }
      const whatsapp = paid
        ? el("a", {
          className: "button button--large button--whatsapp",
          text: "Enviar pedido por WhatsApp",
          attrs: { href: buildWhatsAppUrl(ctx.settings.whatsapp, text), target: "_blank", rel: "noopener" },
        })
        : null;

      const verified = payment.status === "approved" && check.warning === null;
      if (verified) {
        forgetCheckout();
      }
      // «Vaciar mi lista» solo tiene sentido si lo pagado es la lista de este navegador
      // (el pago pudo abrirse en otro dispositivo y terminar aquí).
      const paidThisList = saved !== null && saved.reference === payment.reference;
      if (verified && paidThisList && lines.length > 0) {
        // Un pedido pagado en línea también cuenta para «Repetir mi último pedido».
        ctx.actions.recordSentOrder(payment.reference);
      }
      const clear = verified && paidThisList && lines.length > 0
        ? el("button", {
          className: "link-button",
          text: "Ya lo envié: vaciar mi lista",
          attrs: { type: "button" },
          on: { click: () => { ctx.actions.clearCart(); closeDialog(dialog); } },
        })
        : null;

      show(view, [paid ? details : null, warning, whatsapp, paid ? clear : retry()]);
    })
    .catch((error) => {
      const message = error instanceof PaymentApiError ? error.message : "No pudimos confirmar tu pago. Revisa tu correo de Mercado Pago o escríbenos.";
      show({ tone: "wait", title: "No pudimos confirmar el pago", message }, [retry()]);
    });
}
