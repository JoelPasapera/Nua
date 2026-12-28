// @ts-check

/**
 * @file «Pedidos» en el panel.
 * Responsabilidad única: listar los pedidos registrados en el servidor
 * (WhatsApp, Yape y Mercado Pago), filtrarlos por estado, mostrar el pago
 * conciliado y dejar al dueño marcarlos como pagados, entregados o cancelados.
 * Usa la misma clave de GitHub con la que se publica. Desde aquí se descarga
 * también la copia de todos los pedidos en Excel (js/admin/backup/order-sheets.js).
 *
 * Cada vez que lee los pedidos, y tras cada cambio de estado, recalcula «Lo
 * más pedido» (js/admin/stats/popular-products.js) y deja que el stock
 * automático haga su parte (js/admin/stock/stock-sync.js), avisando de lo que
 * se descontó o se devolvió.
 */

import { el, requireElement } from "../../lib/dom.js";
import { formatMoney, pluralize } from "../../lib/format.js";
import { readGitHubConfig } from "../github/github-config.js";
import { changeOrderStatus, fetchAllOrders, fetchOrders } from "../../data/orders-api.js";
import { ACTION_LABELS, CHANNEL_LABELS, MANUAL_TRANSITIONS, NEEDS_ACTION, STATUS_LABELS, paymentStatusLabel } from "../../domain/order-status.js";
import { formatLimaDateTime } from "../../domain/complaint.js";
import { STORE_NAME } from "../../domain/seo-text.js";
import { ordersBackupName, ordersWorkbook } from "../backup/order-sheets.js";
import { popularProductIds } from "../stats/popular-products.js";
import { describeStockMoves } from "../stock/stock-ledger.js";
import { ordersWithStockTaken, stockIsAutomatic, syncStockWithOrders } from "../stock/stock-sync.js";
import { createBackupButton } from "./backup-button.js";

/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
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
    const state = paymentStatusLabel(order.payment.status);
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

/** Lo que recuerda al dueño que un cambio de stock aún no está en la tienda. */
const PUBLISH_REMINDER = "Pulsa «Publicar en la tienda» para que los clientes vean el stock nuevo.";

/**
 * Recalcula «Lo más pedido» con los pedidos tal como están ahora. La lista
 * viaja en el catálogo y la tienda la muestra desde la siguiente publicación.
 * @param {AdminStore} admin
 * @param {readonly OrderView[]} orders
 * @returns {void}
 */
function refreshPopular(admin, orders) {
  const catalogIds = new Set(admin.store.getState().products.map((product) => product.id));
  admin.setPopular(popularProductIds(orders, catalogIds, new Date()));
}

/**
 * Pone al día lo que el panel deduce de los pedidos: «Lo más pedido» y, si
 * está activo, el stock. Si se movió stock, lo cuenta.
 * @param {AdminStore} admin
 * @param {readonly OrderView[]} orders
 * @param {Toaster} toast
 * @returns {Promise<void>}
 */
async function syncStockAndTell(admin, orders, toast) {
  refreshPopular(admin, orders);
  const moves = await syncStockWithOrders(admin, orders);
  const summary = describeStockMoves(moves);
  if (summary !== "") {
    toast.show(`${summary} ${PUBLISH_REMINDER}`, { tone: "success", durationMs: 12000 });
  }
}

/**
 * Un pedido en la lista.
 * @param {OrderView} order
 * @param {(status: OrderStatus) => Promise<void>} onChange
 * @param {boolean} stockTaken  true si sus unidades ya están descontadas del stock del catálogo.
 * @returns {HTMLDetailsElement}
 */
function orderItem(order, onChange, stockTaken) {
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
      stockTaken ? el("p", { className: "order-item__stock mono", text: "Stock: ya descontado." }) : null,
      el("div", { className: "complaint-item__actions" }, actions),
      feedback,
    ]),
  ]);
}

/**
 * Abre el diálogo de pedidos.
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @param {(pending: number) => void} onCount
 * @returns {Promise<void>}
 */
async function openOrdersDialog(admin, toast, onCount) {
  /** Los pedidos que se ven en el diálogo: los más recientes. */
  /** @type {OrderView[]} */
  let orders = [];
  /** Marca para pedir los pedidos más antiguos que no caben en la lista; null si están todos. */
  /** @type {string | null} */
  let olderOrders = null;
  let token = "";

  // La copia lleva todos los pedidos: los que se ven aquí y, si hay más en el servidor, también los anteriores.
  const backupButton = createBackupButton({
    toast,
    prepare: async (progress) => {
      let all = orders;
      if (olderOrders !== null) {
        const everything = await fetchAllOrders(token, (loaded) => progress(`Leyendo pedidos: ${loaded}…`));
        if (!everything.ok) {
          return everything;
        }
        all = everything.orders;
      }
      const now = new Date();
      return {
        ok: true,
        sheets: ordersWorkbook(all, now, STORE_NAME),
        filename: ordersBackupName(now),
        done: `Copia descargada: ${pluralize(all.length, "pedido", "pedidos")}. Guárdala en un lugar seguro: lleva el nombre con el que yapeó cada cliente.`,
      };
    },
  });

  const body = el("div", { className: "complaints-admin" }, [el("p", { text: "Cargando pedidos…" })]);
  const form = el("form", { className: "admin-confirm__body", attrs: { method: "dialog" } }, [
    el("h2", { className: "admin-confirm__title", text: "Pedidos", attrs: { id: "orders-title" } }),
    body,
    el("div", { className: "admin-confirm__actions" }, [
      backupButton,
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
  token = config.token;
  const result = await fetchOrders(token);
  if (!result.ok) {
    body.replaceChildren(el("p", { className: "field__error", text: result.message }));
    return;
  }
  orders = result.orders;
  olderOrders = result.next;
  backupButton.hidden = orders.length === 0;

  /** @type {HTMLElement[]} */
  const notices = [];
  if (!result.configured) {
    notices.push(el("p", {
      className: "complaints-admin__notice",
      text: "Aún no hay base de datos en Cloudflare, así que los pedidos no se registran. Es la misma que usa el Libro de Reclamaciones: sigue los pasos de «Pedidos» en docs/GUIA-DEL-PANEL.md.",
    }));
  }

  notices.push(el("p", {
    className: "field__optional",
    text: stockIsAutomatic(admin)
      ? "Stock automático activo: al marcar un pedido como pagado o entregado se descuentan sus unidades, y si se cancela, se devuelven."
      : "¿Quieres que el stock se descuente solo con cada pedido pagado o entregado? Actívalo en «Datos de la tienda».",
  }));

  if (olderOrders !== null) {
    notices.push(el("p", {
      className: "field__optional",
      text: `Aquí se ven los ${orders.length} pedidos más recientes. Los anteriores siguen guardados: «Descargar copia en Excel» los trae todos.`,
    }));
  }

  /** Códigos de los pedidos cuyo stock ya está descontado. */
  /** @type {Set<string>} */
  let stockTaken = new Set();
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
      await refreshStock();
      render();
    }, stockTaken.has(order.reference))));
  }

  /** Cuadra el stock con los pedidos tal como están ahora y recuerda cuáles ya están descontados. */
  async function refreshStock() {
    await syncStockAndTell(admin, orders, toast);
    stockTaken = await ordersWithStockTaken(admin, orders);
  }

  body.replaceChildren(...notices, tabs, summary, list);
  await refreshStock();
  render();
}

/**
 * Conecta el botón «Pedidos» y muestra cuántos piden atención.
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @returns {void}
 */
export function initOrders(admin, toast) {
  const button = requireElement("[data-orders]", HTMLButtonElement);
  const badge = requireElement("[data-orders-badge]", HTMLElement);

  /** @param {number} pending */
  const showCount = (pending) => {
    badge.hidden = pending === 0;
    badge.textContent = String(pending);
    button.setAttribute("aria-label", pending === 0 ? "Pedidos" : `Pedidos: ${pending} por atender`);
  };

  button.addEventListener("click", () => {
    void openOrdersDialog(admin, toast, showCount);
  });

  const config = readGitHubConfig();
  if (config !== null) {
    void fetchOrders(config.token).then((result) => {
      if (result.ok) {
        showCount(pendingCount(result.orders));
        // Un pago en línea se confirma solo, sin pasar por el panel: al abrirlo se descuenta su stock.
        void syncStockAndTell(admin, result.orders, toast);
      }
    });
  }
}
