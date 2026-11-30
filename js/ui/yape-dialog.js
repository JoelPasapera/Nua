// @ts-check

/**
 * @file Pago con Yape.
 * Responsabilidad única: mostrar cómo pagar el pedido con Yape (monto exacto,
 * QR, celular y titular) y, cuando el cliente ya pagó, abrir WhatsApp con el
 * pedido y la nota de pago para que adjunte la captura.
 *
 * Yape no ofrece una API pública para cobrar desde una página estática: el
 * pago se hace en la app del cliente y la tienda lo confirma al ver la captura
 * y su propio Yape. Es el flujo habitual de los negocios en Perú.
 */

import { el } from "../lib/dom.js";
import { copyText } from "../lib/clipboard.js";
import { formatMoney } from "../lib/format.js";
import { formatListText, summarizeList } from "../domain/order-list.js";
import { buildWhatsAppUrl } from "../domain/whatsapp.js";
import { formatPhone } from "../data/store-settings.js";
import { closeDialog, openDialog, wireDialogDismiss } from "./components/dialog.js";

/** @typedef {import("../types.js").ResolvedCartLine} ResolvedCartLine */
/** @typedef {import("../data/store-settings.js").StoreSettings} StoreSettings */
/** @typedef {import("./toast.js").Toaster} Toaster */

/**
 * @typedef {Object} YapeDialogOptions
 * @property {StoreSettings} settings
 * @property {string} storeName
 * @property {() => readonly ResolvedCartLine[]} getLines  Lista actual del cliente.
 * @property {() => string} getReference  Código del pedido de la lista actual.
 * @property {(payerName: string) => void} onSend  Al pulsar «Ya yapeé» (registra el pedido).
 * @property {Toaster} toast
 */

/**
 * @typedef {Object} YapeDialog
 * @property {() => void} open
 */

/** Recuerda el nombre del pagador entre visitas (solo en este navegador). */
const PAYER_KEY = "nua:v2:payer-name";

/**
 * Monto como lo escribe el cliente en Yape: "92.60".
 * @param {number} cents
 * @returns {string}
 */
function amountForYape(cents) {
  return (cents / 100).toFixed(2);
}

/** @returns {string} */
function readPayerName() {
  try {
    return localStorage.getItem(PAYER_KEY) ?? "";
  } catch {
    return "";
  }
}

/** @param {string} name */
function savePayerName(name) {
  try {
    localStorage.setItem(PAYER_KEY, name);
  } catch {
    // Sin almacenamiento: solo se pierde la comodidad de recordarlo.
  }
}

/**
 * Botón pequeño de copiar, con aviso del resultado.
 * @param {string} label         Texto accesible ("Copiar monto").
 * @param {() => string} value   Lo que se copia en el momento del clic.
 * @param {string} done          Aviso si se copió.
 * @param {Toaster} toast
 * @returns {HTMLButtonElement}
 */
function copyButton(label, value, done, toast) {
  return el("button", {
    className: "button button--ghost button--small",
    text: "Copiar",
    attrs: { type: "button", "aria-label": label },
    on: {
      click: () => {
        void copyText(value()).then((ok) => {
          toast.show(ok ? done : "No se pudo copiar; escríbelo a mano.", { tone: ok ? "success" : "warning" });
        });
      },
    },
  });
}

/**
 * @param {YapeDialogOptions} options
 * @returns {YapeDialog}
 */
export function createYapeDialog(options) {
  const { settings, storeName, getLines, getReference, onSend, toast } = options;
  const yape = settings.yape;

  const amount = el("strong", { className: "yape__amount-value mono" });
  const payerInput = el("input", {
    className: "input",
    attrs: { id: "yape-payer", type: "text", autocomplete: "name", value: readPayerName(), placeholder: "Ej.: María Quispe" },
  });
  const sendLink = el("a", {
    className: "button button--large button--whatsapp",
    text: "Ya yapeé: enviar pedido por WhatsApp",
    attrs: { target: "_blank", rel: "noopener" },
  });

  /** Total actual en céntimos. */
  const currentTotal = () => summarizeList(getLines()).total;

  /** Rehace el enlace con la lista, el total y el nombre del pagador del momento. */
  function refreshLink() {
    const text = formatListText(getLines(), storeName, new Date(), { method: "Yape", payerName: payerInput.value }, getReference());
    sendLink.href = buildWhatsAppUrl(settings.whatsapp, text);
  }

  const qr = yape.qr === null
    ? null
    : el("figure", { className: "yape__qr" }, [
      el("img", { attrs: { src: yape.qr, alt: `Código QR de Yape de ${yape.holder}`, width: 220, height: 220, loading: "lazy" } }),
      el("figcaption", { text: "Escanéalo con Yape desde otro celular, o usa el número." }),
    ]);

  const dialog = el("dialog", { className: "dialog yape", attrs: { "aria-labelledby": "yape-title" } }, [
    el("div", { className: "yape__body" }, [
      el("header", { className: "yape__head" }, [
        el("h2", { className: "yape__title", text: "Pagar con Yape", attrs: { id: "yape-title" } }),
        el("button", { className: "icon-button", text: "×", attrs: { type: "button", "aria-label": "Cerrar" }, dataset: { dialogClose: "" } }),
      ]),

      el("div", { className: "yape__amount" }, [
        el("span", { className: "yape__label", text: "Monto exacto" }),
        amount,
        copyButton("Copiar monto", () => amountForYape(currentTotal()), "Monto copiado.", toast),
      ]),

      qr,

      el("dl", { className: "yape__data" }, [
        el("dt", { text: "Celular" }),
        el("dd", {}, [
          el("span", { className: "mono", text: formatPhone(yape.number) }),
          copyButton("Copiar celular de Yape", () => yape.number, "Celular copiado.", toast),
        ]),
        el("dt", { text: "A nombre de" }),
        el("dd", { text: yape.holder }),
      ]),

      el("ol", { className: "yape__steps" }, [
        el("li", { text: yape.qr === null ? "Abre Yape y yapea al celular de arriba." : "Abre Yape y paga escaneando el QR o al celular de arriba." }),
        el("li", {}, ["Antes de confirmar, revisa que diga ", el("strong", { text: yape.holder }), " y que el monto sea el exacto."]),
        el("li", { text: "Toma una captura de la constancia de pago." }),
        el("li", { text: "Pulsa el botón verde y adjunta la captura en el chat de WhatsApp." }),
      ]),

      el("label", { className: "field", attrs: { for: "yape-payer" } }, [
        el("span", { className: "field__label", text: "Tu nombre en Yape" }),
        payerInput,
        el("span", { className: "field__optional", text: "Opcional. Nos ayuda a encontrar tu pago más rápido." }),
      ]),

      sendLink,
      el("button", { className: "link-button yape__back", text: "Volver a mi lista", attrs: { type: "button" }, dataset: { dialogClose: "" } }),
    ]),
  ]);

  payerInput.addEventListener("input", () => {
    savePayerName(payerInput.value.trim());
    refreshLink();
  });
  sendLink.addEventListener("click", () => {
    // Se rehace justo antes de salir, por si la lista cambió con el diálogo abierto.
    refreshLink();
    onSend(payerInput.value.trim());
    closeDialog(dialog);
  });

  wireDialogDismiss(dialog);
  document.body.appendChild(dialog);

  return {
    open() {
      amount.textContent = formatMoney(currentTotal());
      refreshLink();
      openDialog(dialog);
    },
  };
}
