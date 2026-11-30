// @ts-check

/**
 * @file «Datos de la tienda» en el panel.
 * Responsabilidad única: editar el número de WhatsApp que recibe los pedidos,
 * los datos de Yape (celular, titular y QR) y los datos legales del Libro de
 * Reclamaciones, validarlos y dejarlos en el estado del panel para que se
 * publiquen junto con el catálogo.
 */

import { el, requireElement } from "../../lib/dom.js";
import { formatPhone, normalizeWhatsApp, normalizeYapeNumber, validateSettings } from "../../data/store-settings.js";
import { processImage } from "../image-processor.js";
import { addPendingImage, displayUrl } from "../image-store.js";
import { randomSuffix } from "../slug.js";

/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../../ui/toast.js").Toaster} Toaster */
/** @typedef {import("../../data/store-settings.js").StoreSettings} StoreSettings */

/** Carpeta del QR. Cada QR nuevo lleva un nombre distinto para que ningún navegador muestre uno viejo guardado. */
const QR_FOLDER = "assets/img";

/**
 * "51916669004" → "+51 916 669 004" (solo para mostrarlo; se guarda sin espacios).
 * @param {string} digits
 * @returns {string}
 */
function formatInternational(digits) {
  const local = digits.slice(-9);
  const country = digits.slice(0, -9);
  return `+${country} ${formatPhone(local)}`;
}

/**
 * Campo con etiqueta y ayuda.
 * @param {string} id
 * @param {string} label
 * @param {HTMLElement} control
 * @param {string} [hint]
 * @returns {HTMLElement}
 */
function field(id, label, control, hint) {
  return el("div", { className: "field" }, [
    el("label", { className: "field__label", text: label, attrs: { for: id } }),
    control,
    hint === undefined ? null : el("span", { className: "field__optional", text: hint }),
  ]);
}

/**
 * Abre el diálogo con una copia de los datos; solo cambia el estado al pulsar «Aplicar».
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @returns {void}
 */
function openSettingsDialog(admin, toast) {
  /** @type {StoreSettings} */
  const draft = structuredClone(admin.store.getState().settings);

  const whatsappInput = el("input", {
    className: "input",
    attrs: { id: "set-whatsapp", type: "tel", inputmode: "tel", autocomplete: "off", value: formatInternational(draft.whatsapp) },
  });
  const yapeInput = el("input", {
    className: "input",
    attrs: { id: "set-yape", type: "tel", inputmode: "tel", autocomplete: "off", value: formatPhone(draft.yape.number) },
  });
  const holderInput = el("input", {
    className: "input",
    attrs: { id: "set-holder", type: "text", autocomplete: "off", value: draft.yape.holder },
  });
  const qrInput = el("input", { attrs: { id: "set-qr", type: "file", accept: "image/*", hidden: true } });
  const qrPreview = el("div", { className: "settings-qr__preview" });
  const qrRemove = el("button", { className: "link-button link-button--danger", text: "Quitar QR", attrs: { type: "button" } });
  const onlineInput = el("input", { attrs: { id: "set-online", type: "checkbox", checked: draft.pagos.mercadoPago } });
  const error = el("p", { className: "field__error", attrs: { role: "alert" } });

  /**
   * Campo de texto de los datos legales.
   * @param {string} id
   * @param {string} value
   * @param {Record<string, string>} [extra]
   * @returns {HTMLInputElement}
   */
  const legalInput = (id, value, extra = {}) => el("input", { className: "input", attrs: { id, type: "text", autocomplete: "off", value, ...extra } });
  const businessInput = legalInput("set-business", draft.legal.businessName);
  const rucInput = legalInput("set-ruc", draft.legal.ruc, { inputmode: "numeric", maxlength: "11" });
  const addressInput = legalInput("set-address", draft.legal.address);
  const emailInput = legalInput("set-legal-email", draft.legal.email, { type: "email" });
  const validityInput = el("input", {
    className: "input",
    attrs: { id: "set-quote-days", type: "number", min: 1, max: 60, step: 1, inputmode: "numeric", value: String(draft.quote.validityDays) },
  });
  const termsInput = el("textarea", {
    className: "input textarea",
    attrs: { id: "set-quote-terms", rows: 3, maxlength: 600, placeholder: "Precios incluyen IGV.\nEntrega en Lima Metropolitana en 48 horas." },
  });
  termsInput.value = draft.quote.terms;

  function renderQr() {
    qrPreview.replaceChildren(draft.yape.qr === null
      ? el("span", { className: "settings-qr__empty", text: "Sin QR. La tienda mostrará solo el número." })
      : el("img", { attrs: { src: displayUrl(draft.yape.qr), alt: "QR de Yape actual", width: 140, height: 140 } }));
    qrRemove.hidden = draft.yape.qr === null;
  }

  qrInput.addEventListener("change", () => {
    const file = qrInput.files?.[0];
    if (file === undefined) {
      return;
    }
    qrPreview.replaceChildren(el("span", { className: "settings-qr__empty", text: "Preparando el QR…" }));
    void processImage(file)
      .then((result) => {
        const path = `${QR_FOLDER}/yape-qr-${randomSuffix()}.${result.extension}`;
        addPendingImage(path, result.full, result.thumb);
        draft.yape.qr = path;
        renderQr();
      })
      .catch((problem) => {
        renderQr();
        error.textContent = problem instanceof Error ? problem.message : String(problem);
      });
  });
  qrRemove.addEventListener("click", () => {
    draft.yape.qr = null;
    renderQr();
  });

  const form = el("form", { className: "admin-confirm__body", attrs: { method: "dialog" } }, [
    el("h2", { className: "admin-confirm__title", text: "Datos de la tienda", attrs: { id: "settings-title" } }),
    el("p", { text: "Los pedidos llegan a este WhatsApp, el pago con Yape muestra estos datos y aquí se activa el pago en línea. Los cambios se publican con el resto del catálogo." }),

    el("h3", { className: "settings__group", text: "WhatsApp" }),
    field("set-whatsapp", "Número que recibe los pedidos", whatsappInput, "Con el código de país: +51 y tu celular."),

    el("h3", { className: "settings__group", text: "Yape" }),
    field("set-yape", "Celular de Yape", yapeInput),
    field("set-holder", "Nombre que aparece en tu Yape", holderInput, "El cliente lo verá antes de pagar; escríbelo igual que en la app."),
    el("div", { className: "field" }, [
      el("span", { className: "field__label", text: "QR de Yape" }),
      el("div", { className: "settings-qr" }, [
        qrPreview,
        el("div", { className: "settings-qr__actions" }, [
          el("label", { className: "button button--ghost button--small", text: "Subir QR", attrs: { for: "set-qr" } }),
          qrInput,
          qrRemove,
        ]),
      ]),
      el("span", { className: "field__optional", text: "En Yape: menú → «Mi QR» → descargar o tomar captura. Recórtala para que solo se vea el QR." }),
    ]),

    el("h3", { className: "settings__group", text: "Pago en línea (Mercado Pago)" }),
    el("label", { className: "settings-toggle", attrs: { for: "set-online" } }, [
      onlineInput,
      el("span", {}, [
        el("strong", { text: "Mostrar «Pagar en línea (tarjeta o Yape)»" }),
        el("span", { className: "field__optional", text: "El cliente paga en Mercado Pago y la tienda confirma el pago sola. Actívalo solo después de poner tu clave de Mercado Pago en Cloudflare (los pasos están en docs/GUIA-DEL-PANEL.md, sección «Cobro automático»)." }),
      ]),
    ]),

    el("h3", { className: "settings__group", text: "Libro de Reclamaciones" }),
    el("p", { className: "field__optional", text: "La ley exige que cada hoja de reclamación muestre quién vende. Estos datos aparecen en la página del Libro de Reclamaciones y en la copia que recibe el cliente." }),
    field("set-business", "Razón social", businessInput, "Si vendes como persona natural con negocio, tu nombre completo, tal como figura en tu RUC."),
    field("set-ruc", "RUC", rucInput, "11 dígitos."),
    field("set-address", "Dirección del negocio", addressInput, "La de tu RUC (domicilio fiscal)."),
    field("set-legal-email", "Correo para avisos de reclamos", emailInput, "Aquí te avisamos de cada hoja nueva. Las respuestas al cliente salen de este correo."),

    el("h3", { className: "settings__group", text: "Cotización en PDF" }),
    el("p", { className: "field__optional", text: "El cliente la descarga desde «Mi lista» con los datos de arriba, sus productos y el total." }),
    field("set-quote-days", "Validez (días)", validityInput, "Si incluye una oferta que vence antes, la cotización vale solo hasta ese día."),
    field("set-quote-terms", "Condiciones (una por línea)", termsInput, "Por ejemplo, si los precios incluyen IGV, plazos de entrega o formas de pago."),

    error,
    el("div", { className: "admin-confirm__actions" }, [
      el("button", { className: "button button--ghost", text: "Cancelar", attrs: { type: "button", value: "cancel" } }),
      el("button", { className: "button", text: "Aplicar", attrs: { type: "submit", value: "ok" } }),
    ]),
  ]);

  const dialog = el("dialog", { className: "dialog admin-confirm admin-confirm--wide", attrs: { "aria-labelledby": "settings-title" } }, [form]);

  // Al corregir un dato, el aviso anterior deja de aplicar.
  form.addEventListener("input", () => {
    error.textContent = "";
  });
  form.querySelector('button[value="cancel"]')?.addEventListener("click", () => dialog.close());
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    draft.whatsapp = normalizeWhatsApp(whatsappInput.value);
    draft.yape.number = normalizeYapeNumber(yapeInput.value);
    draft.yape.holder = holderInput.value.trim();
    draft.pagos.mercadoPago = onlineInput.checked;
    draft.legal = {
      businessName: businessInput.value.trim().replace(/\s+/g, " "),
      ruc: rucInput.value.replace(/\D+/g, ""),
      address: addressInput.value.trim().replace(/\s+/g, " "),
      email: emailInput.value.trim().toLowerCase(),
    };
    draft.quote = {
      validityDays: Number(validityInput.value),
      terms: termsInput.value.replace(/\r\n?/g, "\n").trim(),
    };

    const issues = validateSettings(draft);
    if (issues.length > 0) {
      error.textContent = issues.join(" ");
      return;
    }
    admin.updateSettings(draft);
    toast.show("Datos actualizados. Pulsa «Publicar en la tienda» para que se vean.", { tone: "success" });
    dialog.close();
  });
  dialog.addEventListener("close", () => dialog.remove());

  renderQr();
  document.body.appendChild(dialog);
  dialog.showModal();
}

/**
 * Conecta el botón de la barra lateral.
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @returns {void}
 */
export function initStoreSettings(admin, toast) {
  const button = requireElement("[data-store-settings]", HTMLButtonElement);
  button.addEventListener("click", () => openSettingsDialog(admin, toast));
}
