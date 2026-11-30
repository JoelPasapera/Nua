// @ts-check

/**
 * @file PATCH /api/pedidos/<código> (Cloudflare Pages Function).
 * Responsabilidad única: cambiar el estado de un pedido desde el panel
 * (pagado, entregado, cancelado…), con la clave de GitHub.
 */

import { updateOrderStatus } from "../../../server/orders/order-api.js";

/**
 * @param {{ request: Request, env: import("../../../server/orders/order-api.js").OrderEnv, params: { reference?: string | string[] } }} context
 * @returns {Promise<Response>}
 */
export function onRequestPatch(context) {
  return updateOrderStatus(context.request, context.env, String(context.params.reference ?? ""));
}
