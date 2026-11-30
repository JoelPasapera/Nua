// @ts-check

/**
 * @file Conexión con /api/pedidos.
 * Responsabilidad única: registrar en el servidor los pedidos que el cliente
 * envía por WhatsApp o Yape (tienda), y leer o cambiar su estado (panel).
 */

/** @typedef {import("../types.js").CartLine} CartLine */
/** @typedef {import("../domain/order-status.js").OrderStatus} OrderStatus */
/** @typedef {import("../domain/order-status.js").OrderChannel} OrderChannel */

/**
 * Pedido tal como lo devuelve el servidor.
 * @typedef {Object} OrderView
 * @property {string} reference
 * @property {string} createdAt
 * @property {string} updatedAt
 * @property {OrderChannel} channel
 * @property {OrderStatus} status
 * @property {{ id: string, title: string, quantity: number, unitCents: number }[]} items
 * @property {number} totalCents
 * @property {string} payerName
 * @property {{ id: string, status: string, amountCents: number, method: string, approvedAt: string | null } | null} payment
 * @property {string | null} problem
 */

/**
 * Registra un pedido enviado por WhatsApp. No espera ni falla: si el servidor
 * no responde, el pedido llega igual por WhatsApp. `keepalive` deja terminar la
 * petición aunque el navegador cambie a WhatsApp.
 * @param {string} reference
 * @param {readonly CartLine[]} lines
 * @param {"whatsapp" | "yape"} channel
 * @param {string} [payerName]
 * @returns {void}
 */
export function registerOrder(reference, lines, channel, payerName = "") {
  try {
    void fetch("/api/pedidos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reference, channel, payerName, lines: lines.map(({ productId, variantId, qty }) => ({ productId, variantId, qty })) }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Navegador sin fetch o petición rechazada: el pedido sigue su camino por WhatsApp.
  }
}

/**
 * Mensaje de error de una respuesta JSON.
 * @param {Response} response
 * @returns {Promise<string>}
 */
async function errorMessage(response) {
  try {
    const data = /** @type {{ error?: unknown }} */ (await response.json());
    return typeof data.error === "string" ? data.error : `Error ${response.status}.`;
  } catch {
    return response.status === 404 ? "El registro de pedidos solo funciona en la tienda publicada." : `Error ${response.status}.`;
  }
}

/**
 * @typedef {{ ok: true, orders: OrderView[], configured: boolean, onlinePayments: boolean } | { ok: false, message: string }} OrdersResult
 */

/**
 * Pedidos registrados (panel).
 * @param {string} token  Clave de GitHub del panel.
 * @returns {Promise<OrdersResult>}
 */
export async function fetchOrders(token) {
  try {
    const response = await fetch("/api/pedidos", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!response.ok) {
      return { ok: false, message: await errorMessage(response) };
    }
    const data = /** @type {{ orders: OrderView[], configured: boolean, onlinePayments: boolean }} */ (await response.json());
    return { ok: true, orders: data.orders, configured: data.configured, onlinePayments: data.onlinePayments };
  } catch {
    return { ok: false, message: "No se pudo conectar con el servidor de pedidos." };
  }
}

/**
 * Cambia el estado de un pedido (panel).
 * @param {string} token
 * @param {string} reference
 * @param {OrderStatus} status
 * @returns {Promise<{ ok: true, order: OrderView } | { ok: false, message: string }>}
 */
export async function changeOrderStatus(token, reference, status) {
  try {
    const response = await fetch(`/api/pedidos/${encodeURIComponent(reference)}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!response.ok) {
      return { ok: false, message: await errorMessage(response) };
    }
    const data = /** @type {{ order: OrderView }} */ (await response.json());
    return { ok: true, order: data.order };
  } catch {
    return { ok: false, message: "No se pudo conectar con el servidor de pedidos." };
  }
}
