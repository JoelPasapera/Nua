// @ts-check

/**
 * @file GET /api/pago/estado?id=<pago>&ref=<pedido> (Cloudflare Pages Function).
 * Responsabilidad única: consultar a Mercado Pago el estado real de un pago,
 * conciliarlo con su pedido y contárselo a la tienda.
 *
 * El código del pedido y su detalle (productos y total) solo se entregan si
 * `ref` es el código del pedido de ese pago: quien adivine un número de pago
 * no averigua el código ni ve qué compró otra persona. (Si el código viajara
 * en la respuesta sin pedirlo, bastaría una segunda consulta para ver el
 * detalle.) Nada del comprador se devuelve nunca.
 */

import { fetchPayment, reconcilePayment } from "../../../server/orders/order-api.js";
import { fail, json } from "../../../server/http.js";

/** @typedef {Awaited<ReturnType<typeof reconcilePayment>>} Reconciled */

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
    const payment = await fetchPayment(env, id);
    // Si el registro de pedidos falla, el cliente recibe igual el estado de su pago:
    // el aviso de Mercado Pago (webhook) conciliará el pedido cuando la base vuelva.
    const { order, matches } = await reconcilePayment(env, payment).catch((error) => {
      console.error("[pago/estado] pedido no conciliado", error);
      return /** @type {Reconciled} */ ({ payment, order: null, matches: false });
    });
    // La tienda envía el código que trae la dirección de regreso de Mercado Pago (o el del cobro que abrió).
    const knowsReference = ref !== "" && ref === payment.reference;
    return json({
      ...payment,
      reference: knowsReference ? payment.reference : "",
      order: knowsReference && order !== null
        ? { reference: order.reference, status: order.status, items: order.items, totalCents: order.totalCents, matches }
        : null,
    });
  } catch (error) {
    console.error("[pago/estado]", error);
    const status = error instanceof Error && "status" in error && error.status === 404 ? 404 : 502;
    return fail(status === 404 ? "No se encontró ese pago." : "No se pudo consultar el pago. Inténtalo en un momento.", status);
  }
}
