// @ts-check

/**
 * @file /api/pedidos (Cloudflare Pages Function).
 * Responsabilidad única: registrar los pedidos que el cliente envía por
 * WhatsApp o Yape (POST, público) y entregar la lista al panel (GET, con la
 * clave de GitHub).
 */

import { listOrdersForAdmin, registerOrder } from "../../../server/orders/order-api.js";
import { guarded } from "../../../server/http.js";

/** @typedef {{ request: Request, env: import("../../../server/orders/order-api.js").OrderEnv }} Context */

/**
 * @param {Context} context
 * @returns {Promise<Response>}
 */
export function onRequestPost(context) {
  return guarded("pedidos", "No se pudo registrar el pedido.", () => registerOrder(context.request, context.env));
}

/**
 * @param {Context} context
 * @returns {Promise<Response>}
 */
export function onRequestGet(context) {
  return guarded("pedidos", "No se pudieron leer los pedidos. Inténtalo de nuevo en un momento.", () => listOrdersForAdmin(context.request, context.env));
}
