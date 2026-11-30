// @ts-check

/**
 * @file GET /api/pago/estado?id=<pago>&ref=<pedido> (Cloudflare Pages Function).
 * Responsabilidad única: consultar a Mercado Pago el estado real de un pago,
 * conciliarlo con su pedido y contárselo a la tienda.
 *
 * El detalle del pedido (productos y total) solo se entrega si `ref` es el
 * código del pedido de ese pago: quien adivine un número de pago no ve qué
 * compró otra persona. Nada del comprador se devuelve nunca.
 */

import { applyPayment } from "../../../server/orders/order-api.js";
import { fail, json } from "../../../server/http.js";

/**
 * @param {{ request: Request, env: import("../../../server/orders/order-api.js").OrderEnv }} context
 * @returns {Promise<Response>}
 */
export async function onRequestGet(context) {
  const { request, env } = context;
  const token = env.MP_ACCESS_TOKEN;
  if (typeof token !== "string" || token === "") {
    return fail("El pago en línea aún no está configurado en esta tienda.", 503);
  }

  const params = new URL(request.url).searchParams;
  const id = params.get("id") ?? "";
  if (!/^\d{1,20}$/.test(id)) {
    return fail("Número de pago no válido.", 400);
  }
  const ref = params.get("ref") ?? "";

  try {
    const { payment, order, matches } = await applyPayment(env, id);
    const ownOrder = order !== null && ref !== "" && ref === order.reference;
    return json({
      ...payment,
      order: ownOrder
        ? { reference: order.reference, status: order.status, items: order.items, totalCents: order.totalCents, matches }
        : null,
    });
  } catch (error) {
    console.error("[pago/estado]", error);
    const status = error instanceof Error && "status" in error && error.status === 404 ? 404 : 502;
    return fail(status === 404 ? "No se encontró ese pago." : "No se pudo consultar el pago. Inténtalo en un momento.", status);
  }
}
