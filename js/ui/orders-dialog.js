// @ts-check

/**
 * @file Historial «Mis pedidos».
 * Responsabilidad única: listar los pedidos guardados en este navegador, con el
 * detalle de cada uno en un <details> nativo, y permitir volver a comprarlos.
 */

import { el, requireElement, replaceChildren } from "../lib/dom.js";
import { formatMoney, pluralize } from "../lib/format.js";
import { readStored } from "../core/storage.js";
import { STORAGE_KEYS } from "../state/initial-state.js";
import { deliveryRange, formatDeliveryRange } from "../domain/delivery.js";
import { openDialog, wireDialogDismiss } from "./components/dialog.js";
import { createProductImage } from "./components/product-image.js";

/** @typedef {import("../types.js").Order} Order */
/** @typedef {import("../state/context.js").AppContext} AppContext */

const DATE_FORMAT = new Intl.DateTimeFormat("es-PE", { dateStyle: "long", timeStyle: "short" });

const PAYMENT_LABELS = Object.freeze({
  yape: "Yape o Plin",
  transferencia: "Transferencia bancaria",
  contraentrega: "Pago contra entrega",
});

/**
 * Guardia mínima: lo guardado puede venir de una versión anterior de la tienda.
 * @param {unknown} value
 * @returns {value is Order[]}
 */
function isOrderList(value) {
  if (!Array.isArray(value)) {
    return false;
  }
  return value.every((order) => {
    if (typeof order !== "object" || order === null) {
      return false;
    }
    const candidate = /** @type {Record<string, unknown>} */ (order);
    const summary = /** @type {Record<string, unknown> | null} */ (candidate.summary ?? null);
    return (
      typeof candidate.id === "string" &&
      typeof candidate.createdAt === "string" &&
      Array.isArray(candidate.lines) &&
      summary !== null &&
      typeof summary.total === "number"
    );
  });
}

/**
 * @returns {Order[]}
 */
export function readOrders() {
  return readStored(STORAGE_KEYS.orders, /** @type {Order[]} */ ([]), isOrderList);
}

/**
 * @param {AppContext} ctx
 * @param {{ onReorder: () => void }} hooks
 * @returns {{ open: () => void }}
 */
export function initOrdersDialog(ctx, hooks) {
  const dialog = requireElement("[data-orders-dialog]", HTMLDialogElement);
  wireDialogDismiss(dialog);

  /**
   * @param {Order} order
   * @param {number} index
   * @returns {HTMLElement}
   */
  function createOrderItem(order, index) {
    const date = new Date(order.createdAt);
    const zone = order.customer?.zone ?? "lima";
    const units = order.lines.reduce((sum, line) => sum + line.qty, 0);

    const lines = order.lines.map((line) => {
      const product = ctx.repository.byId.get(line.productId);
      if (product === undefined) {
        return el("li", { className: "order-line order-line--missing", text: `${line.qty} × producto ya no disponible` });
      }
      const variant = ctx.repository.variantOf(product, line.variantId);
      const variantText = product.variants.length > 1 ? ` (${product.variantName.toLowerCase()} ${variant.label})` : "";
      return el("li", { className: "order-line" }, [
        el("span", { className: "order-line__media" }, [createProductImage(variant.thumbnail ?? product.thumbnail, { size: 96 })]),
        el("span", { text: `${line.qty} × ${product.name}${variantText}` }),
      ]);
    });

    return el("details", { className: "order", attrs: { open: index === 0 } }, [
      el("summary", { className: "order__summary" }, [
        el("span", { className: "order__id mono", text: order.id }),
        el("span", { className: "order__date", text: DATE_FORMAT.format(date) }),
        el("span", { className: "order__total mono", text: formatMoney(order.summary.total) }),
      ]),
      el("div", { className: "order__body" }, [
        el("p", { className: "order__status" }, [
          el("strong", { text: "Recibido. " }),
          `Entrega estimada ${formatDeliveryRange(deliveryRange(zone, date))}.`,
        ]),
        el("ul", { className: "order__lines" }, lines),
        el("p", { className: "order__meta", text: `${pluralize(units, "unidad", "unidades")}. Pago: ${PAYMENT_LABELS[order.customer?.payment ?? "yape"] ?? ""}.` }),
        el("button", {
          className: "button button--small button--ghost",
          text: "Volver a comprar",
          attrs: { type: "button" },
          dataset: { reorder: order.id },
        }),
      ]),
    ]);
  }

  function render() {
    const orders = readOrders();

    const content = orders.length === 0
      ? [el("div", { className: "cart-empty" }, [
        el("p", { className: "cart-empty__title", text: "Aún no tienes pedidos." }),
        el("p", { text: "Cuando confirmes uno, lo verás aquí con su fecha de entrega." }),
      ])]
      : orders.map(createOrderItem);

    replaceChildren(dialog, [
      el("div", { className: "orders" }, [
        el("header", { className: "checkout__head" }, [
          el("h2", { className: "checkout__title", text: "Mis pedidos", attrs: { id: "orders-title" } }),
          el("button", { className: "icon-button", text: "×", attrs: { type: "button", "aria-label": "Cerrar" }, dataset: { dialogClose: "" } }),
        ]),
        el("p", { className: "orders__note", text: "Se guardan en este navegador." }),
        ...content,
      ]),
    ]);
  }

  /**
   * Añade al carrito lo que siga disponible de un pedido anterior.
   * @param {string} orderId
   * @returns {void}
   */
  function reorder(orderId) {
    const order = readOrders().find((item) => item.id === orderId);
    if (order === undefined) {
      return;
    }

    let added = 0;
    let skipped = 0;
    for (const line of order.lines) {
      const product = ctx.repository.byId.get(line.productId);
      if (product !== undefined && ctx.actions.addToCart(product, line.variantId, line.qty)) {
        added += 1;
      } else {
        skipped += 1;
      }
    }

    if (added === 0) {
      ctx.toast.show("Ninguno de esos productos está disponible ahora.", { tone: "warning" });
      return;
    }

    const note = skipped > 0 ? ` ${pluralize(skipped, "producto no está disponible", "productos no están disponibles")}.` : "";
    ctx.toast.show(`Añadimos ${pluralize(added, "producto", "productos")} al carrito.${note}`, { tone: "success" });
    dialog.close();
    hooks.onReorder();
  }

  dialog.addEventListener("click", (event) => {
    const target = event.target;
    const button = target instanceof Element ? target.closest("[data-reorder]") : null;
    if (button instanceof HTMLElement) {
      reorder(button.dataset.reorder ?? "");
    }
  });

  for (const trigger of document.querySelectorAll("[data-orders-open]")) {
    trigger.addEventListener("click", () => {
      render();
      openDialog(dialog);
    });
  }

  return {
    open() {
      render();
      openDialog(dialog);
    },
  };
}
