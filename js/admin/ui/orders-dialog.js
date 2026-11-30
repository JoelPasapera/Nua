// @ts-check

/**
 * @file «Pedidos» en el panel.
 * Responsabilidad única: listar los pedidos registrados en el servidor
 * (WhatsApp, Yape y Mercado Pago), filtrarlos por estado, mostrar el pago
 * conciliado y dejar al dueño marcarlos como pagados, entregados o cancelados.
 * Usa la misma clave de GitHub con la que se publica.
 */

import { el, requireElement } from "../../lib/dom.js";
import { formatMoney } from "../../lib/format.js";
import { readGitHubConfig } from "../github/github-config.js";
import { changeOrderStatus, fetchOrders } from "../../data/orders-api.js";
import { ACTION_LABELS, CHANNEL_LABELS, MANUAL_TRANSITIONS, NEEDS_ACTION, STATUS_LABELS } from "../../domain/order-status.js";
import { formatLimaDateTime } from "../../domain/complaint.js";

/** @typedef {import("../../ui/toast.js").Toaster} Toaster */
/** @typedef {import("../../data/orders-api.js").OrderView} OrderView */
/** @typedef {import("../../domain/order-status.js").OrderStatus} OrderStatus */

/**
 * Filtros de la lista.
 * @type {readonly { id: string, label: string, test: (order: OrderView) => boolean }[]}
 */
const FILTERS = Object.freeze([
  { id: "action", label: "Por atender", test: (order) => NEEDS_ACTION.has(order.status) },
  { id: "waiting", label: "Esperando pago", test: (order) => order.status === "esperando_pago" },
  { id: "delivered", label: "Entregados", test: (order) => order.status === "entregado" },
  { id: "cancelled", label: "Cancelados", test: (order) => order.status === "cancelado" },
  { id: "all", label: "Todos", test: () => true },
]);

/** Nombres de los estados de pago de Mercado Pago. */
const PAYMENT_STATUS = Object.freeze({
  approved: "aprobado",
  pending: "pendiente",
  in_process: "en proceso",
  rejected: "rechazado",
  cancelled: "cancelado",
  refunded: "devuelto",
  charged_back: "contracargo",
});

/**
 * Cuántos pedidos piden una acción del dueño.
 * @param {readonly OrderView[]} orders
 * @returns {number}
 */
export function pendingCount(orders) {
  return orders.filter((order) => NEEDS_ACTION.has(order.status)).length;
}

/**
 * Línea que resume el pago de un pedido.
 *
 * Un mismo pedido puede traer las dos cosas: el cliente dijo que yapeó y,
 * además, hay un pago en Mercado Pago (envió la lista con Yape y luego la
 * pagó en línea). Se cuentan las dos, porque si llegaron ambos pagos sobra uno.
 * @param {OrderView} order
 * @returns {string}
 */
export function paymentSummary(order) {
  const payer = order.payerName === "" ? "" : ` a nombre de ${order.payerName}`;
  const yapeClaim = order.channel === "yape" ? `yapeó ${formatMoney(order.totalCents)}${payer}` : null;

  if (order.payment !== null) {
    const state = PAYMENT_STATUS[/** @type {keyof typeof PAYMENT_STATUS} */ (order.payment.status)] ?? order.payment.status;
    const online = `Mercado Pago: ${state}, ${formatMoney(order.payment.amountCents)} (operación ${order.payment.id}, ${order.payment.method})`;
    if (yapeClaim === null) {
      return online;
    }
    return order.payment.status === "approved"
      ? `${online}. Antes dijo que ${yapeClaim}: si ese Yape también llegó, hay un pago de más y toca devolver uno.`
      : `${online}. Además dice que ${yapeClaim}: compruébalo en tu app de Yape antes de marcarlo pagado.`;
  }
  if (yapeClaim !== null) {
    return `Dice que ${yapeClaim}. Compruébalo en tu app de Yape antes de marcarlo pagado.`;
  }
  if (order.channel === "mercadopago") {
    return "Aún no llega el pago de Mercado Pago.";
  }
  return "Coordina el pago por WhatsApp.";
}

/**
 * Un pedido en la lista.
 * @param {OrderView} order
 * @param {(status: OrderStatus) => Promise<void>} onChange
 * @returns {HTMLDetailsElement}
 */
function orderItem(order, onChange) {
  const units = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const feedback = el("p", { className: "complaint-item__feedback", attrs: { role: "status" } });
  const actions = MANUAL_TRANSITIONS[order.status].map((status) => {
    const button = el("button", {
      className: status === "cancelado" ? "button button--ghost button--small" : "button button--small",
      text: ACTION_LABELS[status],
      attrs: { type: "button" },
    });
    button.addEventListener("click", async () => {
      button.disabled = true;
      feedback.textContent = "Guardando…";
      await onChange(status);
      button.disabled = false;
      feedback.textContent = "";
    });
    return button;
  });

  return el("details", { className: `complaint-item order-item order-item--${order.status}` }, [
    el("summary", { className: "complaint-item__summary" }, [
      el("span", { className: "complaint-item__number mono", text: order.reference }),
      el("span", { className: "complaint-item__who", text: `${formatMoney(order.totalCents)} · ${CHANNEL_LABELS[order.channel]}` }),
      el("span", { className: "complaint-item__status", text: `${STATUS_LABELS[order.status]} · ${formatLimaDateTime(order.createdAt)}` }),
    ]),
    el("div", { className: "complaint-item__body" }, [
      order.problem === null ? null : el("p", { className: "complaints-admin__notice", text: order.problem }),
      el("ul", { className: "order-item__lines" }, order.items.map((item) => el("li", {}, [
        el("span", { text: `${item.quantity} × ${item.title}` }),
        el("span", { className: "mono", text: formatMoney(item.unitCents * item.quantity) }),
      ]))),
      el("p", { className: "order-item__total mono", text: `Total ${formatMoney(order.totalCents)} · ${units === 1 ? "1 unidad" : `${units} unidades`}` }),
      el("p", { className: "order-item__payment", text: paymentSummary(order) }),
      el("div", { className: "complaint-item__actions" }, actions),
      feedback,
    ]),
  ]);
}

/**
 * Abre el diálogo de pedidos.
 * @param {Toaster} toast
 * @param {(pending: number) => void} onCount
 * @returns {Promise<void>}
 */
async function openOrdersDialog(toast, onCount) {
  const body = el("div", { className: "complaints-admin" }, [el("p", { text: "Cargando pedidos…" })]);
  const form = el("form", { className: "admin-confirm__body", attrs: { method: "dialog" } }, [
    el("h2", { className: "admin-confirm__title", text: "Pedidos", attrs: { id: "orders-title" } }),
    body,
    el("div", { className: "admin-confirm__actions" }, [
      el("button", { className: "button", text: "Cerrar", attrs: { type: "submit" } }),
    ]),
  ]);
  const dialog = el("dialog", { className: "dialog admin-confirm admin-confirm--categories", attrs: { "aria-labelledby": "orders-title" } }, [form]);
  dialog.addEventListener("close", () => dialog.remove());
  document.body.appendChild(dialog);
  dialog.showModal();

  const config = readGitHubConfig();
  if (config === null) {
    body.replaceChildren(el("p", { text: "Para ver los pedidos, conecta primero GitHub con el botón «Publicar en la tienda». Se usa la misma clave." }));
    return;
  }
  const token = config.token;
  const result = await fetchOrders(token);
  if (!result.ok) {
    body.replaceChildren(el("p", { className: "field__error", text: result.message }));
    return;
  }

  /** @type {HTMLElement[]} */
  const notices = [];
  if (!result.configured) {
    notices.push(el("p", {
      className: "complaints-admin__notice",
      text: "Aún no hay base de datos en Cloudflare, así que los pedidos no se registran. Es la misma que usa el Libro de Reclamaciones: sigue los pasos de «Pedidos» en docs/GUIA-DEL-PANEL.md.",
    }));
  }

  /** @type {OrderView[]} */
  let orders = result.orders;
  let filter = FILTERS[0];
  const tabs = el("div", { className: "segmented order-filters", attrs: { role: "group", "aria-label": "Filtrar pedidos" } });
  const list = el("div", { className: "complaints-admin__list" });
  const summary = el("p", { className: "complaints-admin__summary mono" });

  function render() {
    onCount(pendingCount(orders));
    tabs.replaceChildren(...FILTERS.map((option) => {
      const count = orders.filter(option.test).length;
      return el("button", {
        className: "segmented__btn order-filters__btn",
        text: `${option.label} (${count})`,
        attrs: { type: "button", "aria-pressed": String(option === filter) },
        on: { click: () => { filter = option; render(); } },
      });
    }));
    const shown = orders.filter(filter.test);
    summary.textContent = orders.length === 0 ? "Aún no hay pedidos registrados." : `${shown.length} de ${orders.length} pedidos`;
    list.replaceChildren(...shown.map((order) => orderItem(order, async (status) => {
      const change = await changeOrderStatus(token, order.reference, status);
      if (!change.ok) {
        toast.show(change.message, { tone: "warning" });
        return;
      }
      orders = orders.map((item) => (item.reference === order.reference ? change.order : item));
      toast.show(`${order.reference}: ${STATUS_LABELS[change.order.status]}.`, { tone: "success" });
      render();
    })));
  }

  body.replaceChildren(...notices, tabs, summary, list);
  render();
}

/**
 * Conecta el botón «Pedidos» y muestra cuántos piden atención.
 * @param {Toaster} toast
 * @returns {void}
 */
export function initOrders(toast) {
  const button = requireElement("[data-orders]", HTMLButtonElement);
  const badge = requireElement("[data-orders-badge]", HTMLElement);

  /** @param {number} pending */
  const showCount = (pending) => {
    badge.hidden = pending === 0;
    badge.textContent = String(pending);
    button.setAttribute("aria-label", pending === 0 ? "Pedidos" : `Pedidos: ${pending} por atender`);
  };

  button.addEventListener("click", () => {
    void openOrdersDialog(toast, showCount);
  });

  const config = readGitHubConfig();
  if (config !== null) {
    void fetchOrders(config.token).then((result) => {
      if (result.ok) {
        showCount(pendingCount(result.orders));
      }
    });
  }
}
