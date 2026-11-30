// @ts-check

/**
 * @file /api/pedidos (Cloudflare Pages Function).
 * Responsabilidad única: registrar los pedidos que el cliente envía por
 * WhatsApp o Yape (POST, público) y entregar la lista al panel (GET, con la
 * clave de GitHub).
 */

import { listOrdersForAdmin, registerOrder } from "../../../server/orders/order-api.js";

/** @typedef {{ request: Request, env: import("../../../server/orders/order-api.js").OrderEnv }} Context */

/**
 * @param {Context} context
 * @returns {Promise<Response>}
 */
export function onRequestPost(context) {
  return registerOrder(context.request, context.env);
}

/**
 * @param {Context} context
 * @returns {Promise<Response>}
 */
export function onRequestGet(context) {
  return listOrdersForAdmin(context.request, context.env);
}
