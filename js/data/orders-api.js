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
 * Una página de pedidos. `next` es la marca para pedir la siguiente; null si no hay más.
 * @typedef {{ ok: true, orders: OrderView[], next: string | null, configured: boolean, onlinePayments: boolean } | { ok: false, message: string }} OrdersResult
 */

/**
 * Páginas que se piden como mucho al leer todos los pedidos: un tope para que
 * una respuesta rara del servidor no deje al panel pidiendo páginas sin fin.
 * Con 500 pedidos por página son 250 000 pedidos.
 */
const MAX_PAGES = 500;

/**
 * Pedidos registrados (panel): los más recientes o, con `before`, la página que sigue.
 * @param {string} token  Clave de GitHub del panel.
 * @param {string | null} [before]  El `next` de la página anterior.
 * @returns {Promise<OrdersResult>}
 */
export async function fetchOrders(token, before = null) {
  const url = before === null ? "/api/pedidos" : `/api/pedidos?antes=${encodeURIComponent(before)}`;
  try {
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!response.ok) {
      return { ok: false, message: await errorMessage(response) };
    }
    const data = /** @type {{ orders: OrderView[], next?: string | null, configured: boolean, onlinePayments: boolean }} */ (await response.json());
    return { ok: true, orders: data.orders, next: data.next ?? null, configured: data.configured, onlinePayments: data.onlinePayments };
  } catch {
    return { ok: false, message: "No se pudo conectar con el servidor de pedidos." };
  }
}

/**
 * Todos los pedidos registrados, página a página (para la copia en Excel).
 * @param {string} token
 * @param {(loaded: number) => void} [onProgress]  Avisa de cuántos pedidos van leídos tras cada página.
 * @returns {Promise<{ ok: true, orders: OrderView[] } | { ok: false, message: string }>}
 */
export async function fetchAllOrders(token, onProgress) {
  /** @type {OrderView[]} */
  const orders = [];
  /** @type {string | null} */
  let before = null;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await fetchOrders(token, before);
    if (!result.ok) {
      return result;
    }
    orders.push(...result.orders);
    onProgress?.(orders.length);
    if (result.next === null) {
      return { ok: true, orders };
    }
    before = result.next;
  }
  return { ok: false, message: "Hay demasiados pedidos para leerlos de una vez. Inténtalo de nuevo o pide ayuda." };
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
