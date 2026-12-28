// @ts-check

/**
 * @file «Datos de la tienda» en el panel.
 * Responsabilidad única: editar el número de WhatsApp que recibe los pedidos,
 * los datos de Yape (celular, titular y QR), lo que el cliente debe saber para
 * comprar (entregas, horario, pagos), el texto de la portada y los datos
 * legales del Libro de Reclamaciones, validarlos y dejarlos en el estado del
 * panel para que se publiquen junto con el catálogo.
 */

import { el, requireElement } from "../../lib/dom.js";
import {
  HOME_HEADING_MAX,
  HOME_HIGHLIGHT_MAX,
  HOME_LEAD_MAX,
  HOME_SEO_TITLE_MAX,
  PURCHASE_TEXT_MAX,
  formatPhone,
  normalizeGoogleVerification,
  normalizeSiteUrl,
  normalizeWhatsApp,
  normalizeYapeNumber,
  validateSettings,
} from "../../data/store-settings.js";
import { DEFAULT_MAX_PER_LINE, MAX_PER_LINE_CAP } from "../../data/commerce-rules.js";
import { HOME_TITLE } from "../../domain/seo-text.js";
import { formatLimaDateTime } from "../../domain/complaint.js";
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
  const stockInput = el("input", { attrs: { id: "set-stock-auto", type: "checkbox", checked: draft.stock.auto } });
  const error = el("p", { className: "field__error", attrs: { role: "alert" } });

  /**
   * Campo de un dato de compra: una línea de texto libre, con un ejemplo de lo que se suele escribir.
   * @param {string} id
   * @param {string} value
   * @param {string} example
   * @returns {HTMLInputElement}
   */
  const purchaseInput = (id, value, example) => el("input", {
    className: "input",
    attrs: { id, type: "text", autocomplete: "off", maxlength: String(PURCHASE_TEXT_MAX), placeholder: example, value },
  });
  const areaInput = purchaseInput("set-area", draft.purchase.area, "Lima Metropolitana");
  const shippingInput = purchaseInput("set-shipping", draft.purchase.shipping, "De 24 a 48 horas. Desde S/ 8 según el distrito.");
  const pickupInput = purchaseInput("set-pickup", draft.purchase.pickup, "Gratis en nuestro punto de entrega, previa coordinación.");
  const hoursInput = purchaseInput("set-hours", draft.purchase.hours, "Lunes a sábado, de 9 a. m. a 7 p. m.");
  const paymentInput = purchaseInput("set-payment", draft.purchase.payment, "Yape, Plin, transferencia o efectivo contra entrega.");
  // Máximo de unidades por línea: lo aplican la tienda y el servidor al cobrar.
  const maxPerLineInput = el("input", {
    className: "input",
    attrs: { id: "set-max-per-line", type: "number", min: 1, max: MAX_PER_LINE_CAP, step: 1, inputmode: "numeric", value: String(draft.limits.maxPerLine) },
  });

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
  // De tipo texto: quien escribe «mitienda.pe» sin el https no debe toparse con un aviso del navegador.
  const siteUrlInput = el("input", {
    className: "input",
    attrs: { id: "set-site-url", type: "text", inputmode: "url", autocomplete: "off", spellcheck: "false", placeholder: "https://mitienda.pe", value: draft.site.url },
  });
  const googleInput = el("input", {
    className: "input",
    attrs: { id: "set-google-verification", type: "text", autocomplete: "off", spellcheck: "false", value: draft.site.googleVerification },
  });

  /* ---- Portada: titular, frase subrayada, presentación y título para Google ---- */
  const homeHeadingInput = el("input", {
    className: "input",
    attrs: { id: "set-home-heading", type: "text", autocomplete: "off", maxlength: String(HOME_HEADING_MAX), value: draft.home.heading },
  });
  const homeHighlightInput = el("input", {
    className: "input",
    attrs: { id: "set-home-highlight", type: "text", autocomplete: "off", maxlength: String(HOME_HIGHLIGHT_MAX), value: draft.home.highlight },
  });
  const homeLeadInput = el("textarea", {
    className: "input textarea",
    attrs: { id: "set-home-lead", rows: 3, maxlength: HOME_LEAD_MAX },
  });
  homeLeadInput.value = draft.home.lead;
  const homeTitleInput = el("input", {
    className: "input",
    attrs: { id: "set-home-title", type: "text", autocomplete: "off", maxlength: String(HOME_SEO_TITLE_MAX), placeholder: HOME_TITLE, value: draft.home.seoTitle },
  });
  // Vista previa del titular: enseña qué parte queda subrayada.
  const homePreviewHeading = el("span", {});
  const homePreviewMark = el("span", { className: "settings-home__mark" });
  const homePreview = el("p", { className: "settings-home__preview", attrs: { "aria-live": "polite" } }, [homePreviewHeading, " ", homePreviewMark]);

  /**
   * Una línea limpia: sin espacios de sobra ni saltos, recortada a su largo máximo.
   * @param {string} value
   * @param {number} max
   * @returns {string}
   */
  function cleanLine(value, max) {
    const singleSpaced = value.trim().replace(/\s+/g, " ");
    return singleSpaced.slice(0, max).trim();
  }

  function renderHomePreview() {
    homePreviewHeading.textContent = cleanLine(homeHeadingInput.value, HOME_HEADING_MAX);
    homePreviewMark.textContent = cleanLine(homeHighlightInput.value, HOME_HIGHLIGHT_MAX);
  }
  homeHeadingInput.addEventListener("input", renderHomePreview);
  homeHighlightInput.addEventListener("input", renderHomePreview);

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

    el("h3", { className: "settings__group", text: "Stock automático" }),
    el("label", { className: "settings-toggle", attrs: { for: "set-stock-auto" } }, [
      stockInput,
      el("span", {}, [
        el("strong", { text: "Descontar el stock con cada pedido pagado o entregado" }),
        el("span", {
          className: "field__optional",
          text: draft.stock.auto && draft.stock.since !== null
            ? `Activo desde el ${formatLimaDateTime(draft.stock.since)}. El panel resta las unidades de cada pedido que marcas como pagado o entregado (o que Mercado Pago confirma) y las devuelve si se cancela. Después publica para que la tienda muestre el stock nuevo.`
            : "El panel restará las unidades de cada pedido que marques como pagado o entregado (o que Mercado Pago confirme) y las devolverá si se cancela. Cuenta solo los pedidos que lleguen desde que lo actives; después de cada cambio, publica para que la tienda muestre el stock nuevo.",
        }),
      ]),
    ]),

    el("h3", { className: "settings__group", text: "Cómo comprar y entregas" }),
    el("p", { className: "field__optional", text: "Lo que todo cliente pregunta antes de pedir. Aparece al final de la tienda, en «Mi lista» y en la ficha de cada producto. Lo que dejes vacío no se muestra." }),
    field("set-area", "Zona de entrega", areaInput, "Dónde entregas: distritos, ciudad o «todo el Perú»."),
    field("set-shipping", "Plazo y costo del envío", shippingInput, "Cuánto tarda y cuánto cuesta; si hay envío gratis desde cierto monto, dilo aquí."),
    field("set-pickup", "Recojo", pickupInput, "Solo si el cliente puede pasar a recoger."),
    field("set-hours", "Horario de atención", hoursInput, "Cuándo respondes los pedidos por WhatsApp."),
    field("set-payment", "Formas de pago", paymentInput, "Todas las que aceptas, además de Yape."),
    field(
      "set-max-per-line",
      "Máximo de unidades por producto",
      maxPerLineInput,
      `Cuántas unidades de un mismo producto (o de un mismo tipo) admite un pedido, aunque tengas más stock. De fábrica son ${DEFAULT_MAX_PER_LINE}; súbelo si vendes por mayor.`,
    ),

    el("h3", { className: "settings__group", text: "Portada" }),
    el("p", { className: "field__optional", text: "Lo primero que lee quien entra a la tienda: el titular grande y el texto que lo acompaña. Cuéntalo con tus palabras y con lo que de verdad vendes." }),
    field("set-home-heading", "Titular", homeHeadingInput, "El comienzo de la frase grande de la portada."),
    field("set-home-highlight", "Final del titular, subrayado", homeHighlightInput, "Opcional. Va a continuación, en color y subrayado a mano. Si lo dejas vacío, el titular va solo."),
    el("div", { className: "field" }, [
      el("span", { className: "field__label", text: "Así se lee" }),
      homePreview,
    ]),
    field("set-home-lead", "Presentación", homeLeadInput, "Qué vendes y cómo se pide, en una o dos frases. Es también lo que muestran Google y WhatsApp al compartir la tienda."),
    field("set-home-title", "Título en Google y en la pestaña", homeTitleInput, "Opcional; unos 55 caracteres. Vacío, se usa el que ves en gris."),

    el("h3", { className: "settings__group", text: "Datos del negocio" }),
    el("p", { className: "field__optional" }, [
      "La ley exige decir quién vende. Estos datos aparecen en el Libro de Reclamaciones, en la copia que recibe el cliente y en la ",
      el("a", { text: "política de privacidad", attrs: { href: "privacidad", target: "_blank", rel: "noopener" } }),
      ".",
    ]),
    field("set-business", "Razón social", businessInput, "Si vendes como persona natural con negocio, tu nombre completo, tal como figura en tu RUC."),
    field("set-ruc", "RUC", rucInput, "11 dígitos."),
    field("set-address", "Dirección del negocio", addressInput, "La de tu RUC (domicilio fiscal)."),
    field("set-legal-email", "Correo para avisos de reclamos", emailInput, "Aquí te avisamos de cada hoja nueva. Las respuestas al cliente salen de este correo."),

    el("h3", { className: "settings__group", text: "Cotización en PDF" }),
    el("p", { className: "field__optional", text: "El cliente la descarga desde «Mi lista» con los datos de arriba, sus productos y el total." }),
    field("set-quote-days", "Validez (días)", validityInput, "Si incluye una oferta que vence antes, la cotización vale solo hasta ese día."),
    field("set-quote-terms", "Condiciones (una por línea)", termsInput, "Por ejemplo, si los precios incluyen IGV, plazos de entrega o formas de pago."),

    el("h3", { className: "settings__group", text: "Google y dominio propio" }),
    el("p", { className: "field__optional", text: "Opcionales. Déjalos vacíos hasta que los necesites; la guía del panel explica los pasos." }),
    field("set-google-verification", "Código de verificación de Google", googleInput, "En Google Search Console elige «Etiqueta HTML» y pega aquí la etiqueta que te da (o solo su código). Publica y pulsa «Verificar» en Google."),
    field("set-site-url", "Dirección principal de la tienda", siteUrlInput, "Solo si tienes dominio propio y ya abre la tienda. Google guardará esa dirección en lugar de la de Cloudflare."),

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
    // El stock automático cuenta desde que se enciende: lo anterior lo llevaba el dueño a mano.
    const wasAutomatic = draft.stock.auto && draft.stock.since !== null;
    if (!stockInput.checked) {
      draft.stock = { auto: false, since: null };
    } else if (!wasAutomatic) {
      draft.stock = { auto: true, since: new Date().toISOString() };
    }
    /** Una línea limpia: sin espacios de sobra ni saltos. */
    const oneLine = (/** @type {string} */ value) => value.trim().replace(/\s+/g, " ").slice(0, PURCHASE_TEXT_MAX);
    draft.purchase = {
      area: oneLine(areaInput.value),
      shipping: oneLine(shippingInput.value),
      pickup: oneLine(pickupInput.value),
      hours: oneLine(hoursInput.value),
      payment: oneLine(paymentInput.value),
    };
    draft.legal = {
      businessName: businessInput.value.trim().replace(/\s+/g, " "),
      ruc: rucInput.value.replace(/\D+/g, ""),
      address: addressInput.value.trim().replace(/\s+/g, " "),
      email: emailInput.value.trim().toLowerCase(),
    };
    // Un valor vacío o con decimales no es un entero: la validación lo rechaza con su mensaje.
    draft.limits = { maxPerLine: Number(maxPerLineInput.value) };
    draft.quote = {
      validityDays: Number(validityInput.value),
      terms: termsInput.value.replace(/\r\n?/g, "\n").trim(),
    };
    draft.home = {
      heading: cleanLine(homeHeadingInput.value, HOME_HEADING_MAX),
      highlight: cleanLine(homeHighlightInput.value, HOME_HIGHLIGHT_MAX),
      lead: cleanLine(homeLeadInput.value, HOME_LEAD_MAX),
      seoTitle: cleanLine(homeTitleInput.value, HOME_SEO_TITLE_MAX),
    };
    const typedUrl = siteUrlInput.value.trim();
    const typedCode = googleInput.value.trim();
    draft.site = { url: normalizeSiteUrl(typedUrl), googleVerification: normalizeGoogleVerification(typedCode) };

    const issues = validateSettings(draft);
    // Algo escrito que no se entiende no se guarda en silencio como «vacío»: se avisa.
    if (typedUrl !== "" && draft.site.url === "") {
      issues.push("La dirección de la tienda no se entiende. Escríbela así: https://mitienda.pe");
    }
    if (typedCode !== "" && draft.site.googleVerification === "") {
      issues.push("El código de Google no parece completo: copia la etiqueta entera desde Search Console.");
    }
    if (issues.length > 0) {
      error.textContent = issues.join(" ");
      return;
    }
    admin.updateSettings(draft);
    // Primero se cierra: un aviso mostrado con el diálogo abierto se iría con él.
    dialog.close();
    toast.show("Datos actualizados. Pulsa «Publicar en la tienda» para que se vean.", { tone: "success" });
  });
  dialog.addEventListener("close", () => dialog.remove());

  renderQr();
  renderHomePreview();
  document.body.appendChild(dialog);
  dialog.showModal();
}

/**
 * Conecta el botón de la barra lateral.
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @returns {{ open: () => void }}  `open` abre el diálogo desde otra parte del panel (la revisión del catálogo).
 */
export function initStoreSettings(admin, toast) {
  const button = requireElement("[data-store-settings]", HTMLButtonElement);
  const open = () => openSettingsDialog(admin, toast);
  button.addEventListener("click", open);
  return { open };
}
