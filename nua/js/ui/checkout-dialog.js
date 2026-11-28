// @ts-check

/**
 * @file Formulario de pedido y confirmación.
 * Responsabilidad única: recoger los datos de entrega y pago, validarlos,
 * confirmar el pedido y mostrar el comprobante.
 *
 * Es una demostración: no se cobra nada ni se piden datos de tarjeta. Los
 * métodos de pago son los habituales en Perú (Yape/Plin, transferencia, contra
 * entrega), con instrucciones que se enviarían después por WhatsApp o correo.
 * El pedido se guarda en el historial local del navegador.
 */

import { el, requireElement, replaceChildren } from "../lib/dom.js";
import { formatMoney, pluralize } from "../lib/format.js";
import { readStored, writeStored } from "../core/storage.js";
import { createOrder, validateCheckout } from "../domain/checkout.js";
import { shippingRuleFor } from "../domain/pricing.js";
import { SHIPPING_RULES } from "../data/commerce-rules.js";
import { STORAGE_KEYS } from "../state/initial-state.js";
import { closeDialog, openDialog, wireDialogDismiss } from "./components/dialog.js";
import { deliveryRange, formatDeliveryRange } from "../domain/delivery.js";

/** @typedef {import("../types.js").CheckoutData} CheckoutData */
/** @typedef {import("../types.js").ShippingZone} ShippingZone */
/** @typedef {import("../types.js").PaymentMethod} PaymentMethod */
/** @typedef {import("../types.js").Order} Order */
/** @typedef {import("../types.js").CartSummary} CartSummary */
/** @typedef {import("../domain/checkout.js").CheckoutErrors} CheckoutErrors */
/** @typedef {import("../state/context.js").AppContext} AppContext */

/** Máximo de pedidos que se conservan en el historial local. */
const ORDER_HISTORY_LIMIT = 20;

/** Tiempo simulado de confirmación, para que el cambio de estado se perciba. */
const FAKE_PROCESSING_MS = 700;

/** @type {ReadonlyArray<{ value: PaymentMethod, label: string, hint: string }>} */
const PAYMENT_METHODS = Object.freeze([
  { value: "yape", label: "Yape o Plin", hint: "Te enviamos el número por WhatsApp al confirmar." },
  { value: "transferencia", label: "Transferencia bancaria", hint: "Te enviamos los datos de la cuenta por correo." },
  { value: "contraentrega", label: "Pago contra entrega", hint: "Pagas en efectivo o con Yape al recibir. Solo Lima y Callao." },
]);

/* ---------------------------- Campos ---------------------------- */

/**
 * Campo de texto con etiqueta y espacio para el error.
 * @param {Object} options
 * @param {keyof CheckoutData} options.name
 * @param {string} options.label
 * @param {string} [options.type]
 * @param {string} [options.autocomplete]
 * @param {string} [options.inputmode]
 * @param {string} [options.placeholder]
 * @param {boolean} [options.optional]
 * @param {boolean} [options.wide]
 * @returns {HTMLElement}
 */
function textField({ name, label, type = "text", autocomplete, inputmode, placeholder, optional = false, wide = false }) {
  const id = `checkout-${name}`;
  const errorId = `${id}-error`;

  return el("div", { className: wide ? "field field--wide" : "field" }, [
    el("label", { className: "field__label", attrs: { for: id } }, [
      label,
      optional ? el("span", { className: "field__optional", text: " (opcional)" }) : null,
    ]),
    el("input", {
      className: "input",
      attrs: {
        id,
        name,
        type,
        autocomplete,
        inputmode,
        placeholder,
        required: !optional,
        "aria-describedby": errorId,
      },
    }),
    el("p", { className: "field__error", attrs: { id: errorId } }),
  ]);
}

/**
 * @returns {HTMLElement}
 */
function zoneField() {
  return el("div", { className: "field" }, [
    el("label", { className: "field__label", text: "Zona de envío", attrs: { for: "checkout-zone" } }),
    el(
      "select",
      { className: "select", attrs: { id: "checkout-zone", name: "zone", "aria-describedby": "checkout-zone-error" } },
      SHIPPING_RULES.map((rule) =>
        el("option", { text: rule.label, attrs: { value: rule.zone } }),
      ),
    ),
    el("p", { className: "field__error", attrs: { id: "checkout-zone-error" } }),
  ]);
}

/**
 * @returns {HTMLFieldSetElement}
 */
function paymentField() {
  return el("fieldset", { className: "field field--wide payment-options" }, [
    el("legend", { className: "field__label", text: "Forma de pago" }),
    ...PAYMENT_METHODS.map((method, index) =>
      el("label", { className: "payment-option" }, [
        el("input", { className: "radio", attrs: { type: "radio", name: "payment", value: method.value, checked: index === 0 } }),
        el("span", { className: "payment-option__text" }, [
          el("span", { className: "payment-option__label", text: method.label }),
          el("span", { className: "payment-option__hint", text: method.hint }),
        ]),
      ]),
    ),
    el("p", { className: "field__error", attrs: { id: "checkout-payment-error" } }),
  ]);
}

/* ---------------------------- Lectura y errores ---------------------------- */

/**
 * @param {string} value
 * @returns {value is ShippingZone}
 */
function isZone(value) {
  return value === "lima" || value === "callao" || value === "provincias";
}

/**
 * @param {string} value
 * @returns {value is PaymentMethod}
 */
function isPayment(value) {
  return value === "yape" || value === "transferencia" || value === "contraentrega";
}

/**
 * @param {HTMLFormElement} form
 * @returns {CheckoutData}
 */
function readForm(form) {
  const data = new FormData(form);
  const text = (/** @type {string} */ name) => String(data.get(name) ?? "");
  const zone = text("zone");
  const payment = text("payment");

  return {
    fullName: text("fullName"),
    email: text("email"),
    phone: text("phone"),
    zone: isZone(zone) ? zone : "lima",
    district: text("district"),
    address: text("address"),
    reference: text("reference"),
    payment: isPayment(payment) ? payment : "yape",
    notes: text("notes"),
    acceptTerms: data.get("acceptTerms") === "on",
  };
}

/**
 * Muestra los errores junto a cada campo y devuelve el primer campo con error.
 * @param {HTMLFormElement} form
 * @param {CheckoutErrors} errors
 * @returns {HTMLElement | null}
 */
function renderErrors(form, errors) {
  /** @type {HTMLElement | null} */
  let first = null;

  for (const message of form.querySelectorAll(".field__error")) {
    const name = message.id.replace(/^checkout-/, "").replace(/-error$/, "");
    const error = errors[/** @type {keyof CheckoutData} */ (name)];
    message.textContent = error ?? "";

    const field = form.elements.namedItem(name);
    const controls = field instanceof RadioNodeList ? [...field] : [field];

    for (const control of controls) {
      if (control instanceof HTMLElement) {
        control.toggleAttribute("aria-invalid", error !== undefined);
        if (error !== undefined && first === null) {
          first = control;
        }
      }
    }
  }

  return first;
}

/* ---------------------------- Inicio ---------------------------- */

/**
 * @typedef {Object} CheckoutDialog
 * @property {() => void} open
 * @property {() => void} close
 */

/**
 * @param {AppContext} ctx
 * @returns {CheckoutDialog}
 */
export function initCheckoutDialog(ctx) {
  const dialog = requireElement("[data-checkout-dialog]", HTMLDialogElement);
  wireDialogDismiss(dialog);

  /** Zona elegida en el formulario; el resumen se recalcula al cambiarla. */
  /** @type {ShippingZone} */
  let zone = "lima";

  /** Al cerrar el diálogo se cancela el resumen en vivo. */
  /** @type {(() => void) | null} */
  let unsubscribeSummary = null;

  /**
   * @param {CartSummary} summary
   * @returns {HTMLElement[]}
   */
  function summaryContent(summary) {
    const lines = ctx.selectors.resolvedCart(ctx.store.getState());
    const rule = shippingRuleFor(zone);

    return [
      el("h3", { className: "checkout-summary__title", text: "Tu pedido" }),
      el(
        "ul",
        { className: "checkout-summary__lines" },
        lines.map((line) =>
          el("li", {}, [
            el("span", { text: `${line.qty} × ${line.product.name}${line.product.variants.length > 1 ? ` (${line.product.variantName.toLowerCase()} ${line.variant.label})` : ""}` }),
            el("span", { className: "mono", text: formatMoney(line.lineTotal) }),
          ]),
        ),
      ),
      el("dl", { className: "summary" }, [
        el("dt", { text: "Subtotal" }),
        el("dd", { className: "mono", text: formatMoney(summary.subtotal) }),
        ...(summary.discount > 0
          ? [el("dt", { className: "summary__discount", text: `Cupón ${summary.coupon?.code ?? ""}` }), el("dd", { className: "mono summary__discount", text: `− ${formatMoney(summary.discount)}` })]
          : []),
        el("dt", { text: `Envío a ${rule.label}` }),
        el("dd", { className: "mono", text: summary.shipping === 0 ? "Gratis" : formatMoney(summary.shipping) }),
        el("dt", { className: "summary__total", text: "Total" }),
        el("dd", { className: "mono summary__total", text: formatMoney(summary.total) }),
      ]),
      el("p", { className: "checkout-summary__eta", text: `Entrega estimada ${formatDeliveryRange(deliveryRange(zone, new Date()))} (${rule.eta}).` }),
    ];
  }

  /**
   * @returns {HTMLFormElement}
   */
  function buildForm() {
    return el("form", { className: "checkout-form", attrs: { novalidate: true }, dataset: { checkoutForm: "" } }, [
      el("fieldset", { className: "checkout-form__group" }, [
        el("legend", { className: "checkout-form__legend", text: "Tus datos" }),
        textField({ name: "fullName", label: "Nombre y apellido", autocomplete: "name", wide: true }),
        textField({ name: "email", label: "Correo", type: "email", autocomplete: "email", placeholder: "nombre@correo.com" }),
        textField({ name: "phone", label: "Celular", type: "tel", autocomplete: "tel-national", inputmode: "tel", placeholder: "987 654 321" }),
      ]),
      el("fieldset", { className: "checkout-form__group" }, [
        el("legend", { className: "checkout-form__legend", text: "Entrega" }),
        zoneField(),
        textField({ name: "district", label: "Distrito o ciudad", autocomplete: "address-level2" }),
        textField({ name: "address", label: "Dirección", autocomplete: "street-address", placeholder: "Av. Grau 123, dpto. 401", wide: true }),
        textField({ name: "reference", label: "Referencia", optional: true, placeholder: "Frente al parque", wide: true }),
      ]),
      el("fieldset", { className: "checkout-form__group" }, [
        el("legend", { className: "checkout-form__legend", text: "Pago" }),
        paymentField(),
        el("div", { className: "field field--wide" }, [
          el("label", { className: "field__label", attrs: { for: "checkout-notes" } }, ["Notas para el pedido", el("span", { className: "field__optional", text: " (opcional)" })]),
          el("textarea", { className: "input textarea", attrs: { id: "checkout-notes", name: "notes", rows: 2, maxlength: 300 } }),
        ]),
        el("div", { className: "field field--wide" }, [
          el("label", { className: "filter-option" }, [
            el("input", { className: "checkbox", attrs: { type: "checkbox", name: "acceptTerms", "aria-describedby": "checkout-acceptTerms-error" } }),
            el("span", { text: "Acepto las condiciones de venta y la política de cambios (7 días)." }),
          ]),
          el("p", { className: "field__error", attrs: { id: "checkout-acceptTerms-error" } }),
        ]),
      ]),
      el("button", { className: "button button--large button--block", text: "Confirmar pedido", attrs: { type: "submit" }, dataset: { submit: "" } }),
    ]);
  }

  /**
   * Comprobante tras confirmar.
   * @param {Order} order
   * @returns {HTMLElement}
   */
  function buildConfirmation(order) {
    const method = PAYMENT_METHODS.find((item) => item.value === order.customer.payment);
    const firstName = order.customer.fullName.trim().split(/\s+/)[0];

    return el("div", { className: "confirmation" }, [
      el("p", { className: "confirmation__stamp mono", text: "Pedido recibido" }),
      el("h2", { className: "confirmation__title", text: `¡Gracias, ${firstName}! Tu pedido está confirmado.`, attrs: { id: "checkout-title", tabindex: -1 } }),
      el("p", { className: "confirmation__id" }, ["Número de pedido: ", el("strong", { className: "mono", text: order.id })]),
      el("dl", { className: "summary" }, [
        el("dt", { text: pluralize(order.summary.itemCount, "unidad", "unidades") }),
        el("dd", { className: "mono", text: formatMoney(order.summary.subtotal) }),
        el("dt", { text: "Descuento y envío" }),
        el("dd", { className: "mono", text: formatMoney(order.summary.shipping - order.summary.discount) }),
        el("dt", { className: "summary__total", text: "Total" }),
        el("dd", { className: "mono summary__total", text: formatMoney(order.summary.total) }),
      ]),
      el("p", { text: `Forma de pago: ${method?.label ?? ""}. ${method?.hint ?? ""}` }),
      el("p", { text: `Entrega estimada ${formatDeliveryRange(deliveryRange(order.customer.zone, new Date(order.createdAt)))}. Puedes revisar este pedido en «Mis pedidos».` }),
      el("p", { text: `Enviaremos la confirmación a ${order.customer.email} y te escribiremos al ${order.customer.phone}.` }),
      el("button", { className: "button button--large", text: "Seguir comprando", attrs: { type: "button" }, dataset: { dialogClose: "" } }),
    ]);
  }

  /**
   * @param {Order} order
   * @returns {void}
   */
  function saveOrder(order) {
    const history = readStored(STORAGE_KEYS.orders, /** @type {Order[]} */ ([]), Array.isArray);
    writeStored(STORAGE_KEYS.orders, [order, ...history].slice(0, ORDER_HISTORY_LIMIT));
  }

  /**
   * Activa o desactiva "contra entrega" según la zona.
   * @param {HTMLFormElement} form
   * @returns {void}
   */
  function syncPaymentAvailability(form) {
    const allowsCash = shippingRuleFor(zone).cashOnDelivery;
    const cash = form.querySelector("input[name='payment'][value='contraentrega']");
    if (!(cash instanceof HTMLInputElement)) {
      return;
    }
    cash.disabled = !allowsCash;
    cash.closest(".payment-option")?.toggleAttribute("data-disabled", !allowsCash);
    if (!allowsCash && cash.checked) {
      const first = form.querySelector("input[name='payment']");
      if (first instanceof HTMLInputElement) {
        first.checked = true;
      }
    }
  }

  function open() {
    const state = ctx.store.getState();
    if (state.cart.length === 0) {
      ctx.toast.show("Tu carrito está vacío.");
      return;
    }

    zone = "lima";
    const form = buildForm();
    const summaryBox = el("aside", { className: "checkout-summary", attrs: { "aria-label": "Resumen del pedido" } });

    replaceChildren(dialog, [
      el("div", { className: "checkout" }, [
        el("header", { className: "checkout__head" }, [
          el("h2", { className: "checkout__title", text: "Finalizar pedido", attrs: { id: "checkout-title" } }),
          el("button", { className: "icon-button", text: "×", attrs: { type: "button", "aria-label": "Cerrar" }, dataset: { dialogClose: "" } }),
        ]),
        el("div", { className: "checkout__body" }, [form, summaryBox]),
      ]),
    ]);

    // El resumen sigue al carrito y a la zona mientras el diálogo está abierto.
    unsubscribeSummary?.();
    const renderSummary = () => replaceChildren(summaryBox, summaryContent(ctx.selectors.cartSummary(ctx.store.getState(), zone)));
    renderSummary();
    unsubscribeSummary = ctx.store.subscribe(renderSummary);

    form.addEventListener("change", (event) => {
      const target = event.target;
      if (target instanceof HTMLSelectElement && target.name === "zone" && isZone(target.value)) {
        zone = target.value;
        syncPaymentAvailability(form);
        renderSummary();
      }
    });

    // Al corregir un campo, su error desaparece en cuanto vuelve a ser válido.
    form.addEventListener("input", () => {
      if (form.dataset.submitted === "true") {
        renderErrors(form, validateCheckout(readForm(form)));
      }
    });

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      form.dataset.submitted = "true";
      submit(form);
    });

    openDialog(dialog);
    const firstInput = form.querySelector("input");
    firstInput?.focus();
  }

  /**
   * @param {HTMLFormElement} form
   * @returns {void}
   */
  function submit(form) {
    if (!navigator.onLine) {
      ctx.toast.show("Necesitas conexión a internet para confirmar el pedido. Tus datos siguen aquí.", { tone: "warning" });
      return;
    }

    const data = readForm(form);
    const errors = validateCheckout(data);
    const firstInvalid = renderErrors(form, errors);

    if (firstInvalid !== null) {
      firstInvalid.focus();
      ctx.toast.show("Revisa los campos marcados.", { tone: "warning" });
      return;
    }

    const button = form.querySelector("[data-submit]");
    if (button instanceof HTMLButtonElement) {
      button.disabled = true;
      button.textContent = "Confirmando…";
    }

    setTimeout(() => {
      const state = ctx.store.getState();
      const summary = ctx.selectors.cartSummary(state, data.zone);
      const order = createOrder(state.cart, summary, data);

      saveOrder(order);
      unsubscribeSummary?.();
      unsubscribeSummary = null;
      ctx.actions.clearCart();

      const confirmation = buildConfirmation(order);
      replaceChildren(dialog, [el("div", { className: "checkout" }, [confirmation])]);
      confirmation.querySelector("h2")?.focus();
    }, FAKE_PROCESSING_MS);
  }

  dialog.addEventListener("close", () => {
    unsubscribeSummary?.();
    unsubscribeSummary = null;
  });

  return {
    open,
    close: () => closeDialog(dialog),
  };
}
