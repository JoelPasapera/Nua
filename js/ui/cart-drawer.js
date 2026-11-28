// @ts-check

/**
 * @file Cajón del carrito.
 * Responsabilidad única: mostrar las líneas del carrito, permitir cambiar
 * cantidades, quitar líneas (con deshacer), aplicar cupones y pasar al pago.
 * El envío se estima para Lima; se recalcula en el formulario de pedido.
 */

import { el, requireElement, replaceChildren } from "../lib/dom.js";
import { formatMoney, pluralize } from "../lib/format.js";
import { createProductImage } from "./components/product-image.js";
import { lineKey, maxQtyFor } from "../domain/cart.js";
import { FREE_SHIPPING_THRESHOLD } from "../data/commerce-rules.js";
import { buildProductHash } from "../core/router.js";
import { closeDialog, openDialog, wireDialogDismiss } from "./components/dialog.js";
import { createQuantityStepper } from "./components/quantity-stepper.js";
import { suggestForFreeShipping } from "../domain/recommendations.js";

/** @typedef {import("../types.js").ResolvedCartLine} ResolvedCartLine */
/** @typedef {import("../types.js").CartSummary} CartSummary */
/** @typedef {import("../state/context.js").AppContext} AppContext */

/** Zona usada para la estimación del cajón. */
const ESTIMATE_ZONE = "lima";

/** Sugerencias para llegar al envío gratis. */
const UPSELL_LIMIT = 3;

/**
 * @typedef {Object} CartDrawer
 * @property {() => void} open
 * @property {() => void} close
 */

/**
 * Fila de resumen (término y valor).
 * @param {string} term
 * @param {string} value
 * @param {string} [modifier]
 * @returns {HTMLElement[]}
 */
function summaryRow(term, value, modifier = "") {
  return [
    el("dt", { className: modifier, text: term }),
    el("dd", { className: `mono ${modifier}`.trim(), text: value }),
  ];
}

/**
 * @param {AppContext} ctx
 * @param {{ onCheckout: () => void }} hooks
 * @returns {CartDrawer}
 */
export function initCartDrawer(ctx, hooks) {
  const dialog = requireElement("[data-cart-dialog]", HTMLDialogElement);
  const body = requireElement("[data-cart-body]", HTMLElement);
  const foot = requireElement("[data-cart-foot]", HTMLElement);
  wireDialogDismiss(dialog);

  /* ---------------------------- Líneas ---------------------------- */

  /**
   * @param {ResolvedCartLine} line
   * @returns {HTMLLIElement}
   */
  function createLine(line) {
    const { product, variant } = line;

    const stepper = createQuantityStepper({
      value: line.qty,
      min: 1,
      max: Math.max(1, maxQtyFor(product)),
      label: `Cantidad de ${product.name}`,
      onChange: (qty) => ctx.actions.setLineQty(line.key, qty),
    });

    return el("li", { className: "cart-line", dataset: { key: line.key } }, [
      el("a", { className: "cart-line__media", attrs: { href: buildProductHash(product.slug), tabindex: -1, "aria-hidden": "true" } }, [
        createProductImage(variant.thumbnail ?? product.thumbnail, { size: 120 }),
      ]),
      el("div", { className: "cart-line__info" }, [
        el("a", { className: "cart-line__name", text: product.name, attrs: { href: buildProductHash(product.slug) }, dataset: { closeCart: "" } }),
        product.variants.length > 1 ? el("p", { className: "cart-line__variant", text: `${product.variantName}: ${variant.label}` }) : null,
        el("p", { className: "cart-line__unit mono", text: `${formatMoney(product.price)} c/u` }),
        el("div", { className: "cart-line__controls" }, [
          stepper.element,
          el("button", {
            className: "link-button",
            text: "Quitar",
            attrs: { type: "button", "aria-label": `Quitar ${product.name} del carrito` },
            dataset: { removeKey: line.key },
          }),
        ]),
      ]),
      el("p", { className: "cart-line__total mono", text: formatMoney(line.lineTotal) }),
    ]);
  }

  /**
   * Bloque «Completa tu pedido»: productos que ayudan a llegar al envío gratis.
   * @param {readonly ResolvedCartLine[]} lines
   * @param {CartSummary} summary
   * @returns {HTMLElement | null}
   */
  function createUpsell(lines, summary) {
    const cartDepartments = new Set();
    for (const line of lines) {
      cartDepartments.add(ctx.repository.departmentOf(line.product.category) ?? "");
    }

    const suggestions = suggestForFreeShipping({
      products: ctx.repository.products,
      cartProductIds: new Set(lines.map((line) => line.product.id)),
      remaining: summary.freeShippingRemaining,
      cartDepartments,
      departmentOf: ctx.repository.departmentOf,
      limit: UPSELL_LIMIT,
    });

    if (suggestions.length === 0) {
      return null;
    }

    return el("section", { className: "upsell", attrs: { "aria-labelledby": "upsell-title" } }, [
      el("h3", { className: "upsell__title", text: "Completa tu pedido y no pagues envío", attrs: { id: "upsell-title" } }),
      el("ul", { className: "upsell__list" }, suggestions.map((product) =>
        el("li", { className: "upsell__item" }, [
          el("span", { className: "upsell__media" }, [createProductImage(product.thumbnail, { size: 96 })]),
          el("span", { className: "upsell__info" }, [
            el("span", { className: "upsell__name", text: product.name }),
            el("span", { className: "upsell__price mono", text: formatMoney(product.price) }),
          ]),
          el("button", {
            className: "button button--small button--ghost",
            text: "Añadir",
            attrs: { type: "button", "aria-label": `Añadir ${product.name}` },
            dataset: { upsellId: product.id },
          }),
        ]),
      )),
    ]);
  }

  function createEmptyState() {
    return el("div", { className: "cart-empty" }, [
      el("p", { className: "cart-empty__title", text: "Tu carrito está vacío." }),
      el("p", { text: "Empieza por un jabón artesanal o busca lo que necesitas." }),
      el("button", { className: "button", text: "Explorar el catálogo", attrs: { type: "button" }, dataset: { dialogClose: "" } }),
    ]);
  }

  /* ---------------------------- Pie: envío, cupón, totales ---------------------------- */

  /**
   * @param {CartSummary} summary
   * @returns {HTMLElement}
   */
  function createShippingProgress(summary) {
    const reached = summary.freeShippingRemaining <= 0;
    const progress = Math.min(1, (summary.subtotal - summary.discount) / FREE_SHIPPING_THRESHOLD);

    const message = reached
      ? "Tu envío es gratis."
      : `Te faltan ${formatMoney(summary.freeShippingRemaining)} para el envío gratis.`;

    return el("div", { className: "shipping-progress", dataset: { reached: String(reached) } }, [
      el("p", { className: "shipping-progress__text", text: message }),
      el("progress", { className: "shipping-progress__bar", attrs: { max: 100, value: Math.round(progress * 100), "aria-label": "Progreso hacia el envío gratis" } }),
    ]);
  }

  /**
   * @param {CartSummary} summary
   * @returns {HTMLFormElement}
   */
  function createCouponForm(summary) {
    const input = el("input", {
      className: "input mono",
      attrs: {
        type: "text",
        name: "coupon",
        autocomplete: "off",
        spellcheck: "false",
        placeholder: "Código de cupón",
        "aria-label": "Código de cupón",
        "aria-describedby": "coupon-message",
        value: summary.coupon?.code ?? "",
      },
    });

    const message = summary.coupon === null
      ? null
      : el("p", {
        className: summary.coupon.valid ? "coupon__message coupon__message--ok" : "coupon__message coupon__message--error",
        text: summary.coupon.message,
        attrs: { id: "coupon-message" },
      });

    const remove = summary.coupon === null
      ? null
      : el("button", { className: "link-button", text: "Quitar cupón", attrs: { type: "button" }, dataset: { removeCoupon: "" } });

    return el("form", { className: "coupon", attrs: { "aria-label": "Cupón de descuento" }, dataset: { couponForm: "" } }, [
      el("div", { className: "coupon__row" }, [
        input,
        el("button", { className: "button button--ghost", text: "Aplicar", attrs: { type: "submit" } }),
      ]),
      message,
      remove,
    ]);
  }

  /**
   * @param {CartSummary} summary
   * @returns {HTMLElement[]}
   */
  function createFoot(summary) {
    const rows = [
      ...summaryRow(`Subtotal (${pluralize(summary.itemCount, "unidad", "unidades")})`, formatMoney(summary.subtotal)),
      ...(summary.discount > 0 ? summaryRow("Descuento", `− ${formatMoney(summary.discount)}`, "summary__discount") : []),
      ...summaryRow("Envío estimado a Lima", summary.shipping === 0 ? "Gratis" : formatMoney(summary.shipping)),
      ...summaryRow("Total", formatMoney(summary.total), "summary__total"),
    ];

    return [
      createShippingProgress(summary),
      createCouponForm(summary),
      el("dl", { className: "summary" }, rows),
      el("button", {
        className: "button button--large button--block",
        text: "Continuar con el pedido",
        attrs: { type: "button" },
        dataset: { checkout: "" },
      }),
    ];
  }

  /* ---------------------------- Pintado ---------------------------- */

  /**
   * Conserva el foco en la misma línea tras repintar (por ejemplo, al pulsar +).
   * @returns {() => void}
   */
  function rememberFocus() {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !dialog.contains(active)) {
      return () => {};
    }
    const lineKeyValue = active.closest("[data-key]")?.getAttribute("data-key");
    const label = active.getAttribute("aria-label");
    return () => {
      if (lineKeyValue === null || lineKeyValue === undefined) {
        return;
      }
      const line = body.querySelector(`[data-key="${CSS.escape(lineKeyValue)}"]`);
      const match = label === null ? null : line?.querySelector(`[aria-label="${CSS.escape(label)}"]`);
      if (match instanceof HTMLElement && !match.hasAttribute("disabled")) {
        match.focus();
      }
    };
  }

  ctx.store.select(
    (state) => ({
      lines: ctx.selectors.resolvedCart(state),
      summary: ctx.selectors.cartSummary(state, ESTIMATE_ZONE),
    }),
    ({ lines, summary }) => {
      const restoreFocus = rememberFocus();

      if (lines.length === 0) {
        replaceChildren(body, [createEmptyState()]);
        replaceChildren(foot, []);
        foot.hidden = true;
        return;
      }

      replaceChildren(body, [
        el("ul", { className: "cart-lines" }, lines.map(createLine)),
        createUpsell(lines, summary),
      ]);
      replaceChildren(foot, createFoot(summary));
      foot.hidden = false;
      restoreFocus();
    },
    { shallow: true },
  );

  /* ---------------------------- Eventos ---------------------------- */

  dialog.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }

    const removeButton = target.closest("[data-remove-key]");
    if (removeButton instanceof HTMLElement) {
      removeWithUndo(removeButton.dataset.removeKey ?? "");
      return;
    }

    const upsellButton = target.closest("[data-upsell-id]");
    if (upsellButton instanceof HTMLElement) {
      const product = ctx.repository.byId.get(upsellButton.dataset.upsellId ?? "");
      if (product !== undefined) {
        ctx.actions.addToCart(product, product.variants[0].id, 1);
        ctx.toast.show(`Añadiste ${product.name} al carrito.`, { tone: "success" });
      }
      return;
    }

    if (target.closest("[data-remove-coupon]") !== null) {
      ctx.actions.setCoupon(null);
      return;
    }

    if (target.closest("[data-checkout]") !== null) {
      closeDialog(dialog);
      hooks.onCheckout();
      return;
    }

    if (target.closest("[data-close-cart]") !== null) {
      closeDialog(dialog);
    }
  });

  dialog.addEventListener("submit", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.hasAttribute("data-coupon-form")) {
      return;
    }
    event.preventDefault();
    const field = form.elements.namedItem("coupon");
    if (field instanceof HTMLInputElement) {
      ctx.actions.setCoupon(field.value);
    }
  });

  /** @param {string} key */
  function removeWithUndo(key) {
    const cart = ctx.store.getState().cart;
    const index = cart.findIndex((line) => lineKey(line.productId, line.variantId) === key);
    const line = cart[index];
    if (line === undefined) {
      return;
    }

    const name = ctx.repository.byId.get(line.productId)?.name ?? "El producto";
    ctx.actions.removeLine(key);
    ctx.toast.show(`Quitaste ${name} del carrito.`, {
      action: { label: "Deshacer", onClick: () => ctx.actions.restoreLine(line, index) },
    });
  }

  for (const trigger of document.querySelectorAll("[data-cart-open]")) {
    trigger.addEventListener("click", () => openDialog(dialog));
  }

  return {
    open: () => openDialog(dialog),
    close: () => closeDialog(dialog),
  };
}
