// @ts-check

/**
 * @file POST /api/pago/crear (Cloudflare Pages Function).
 * Responsabilidad única: recibir la lista del cliente, ponerle precio con el
 * catálogo publicado, registrar el pedido y devolver la dirección de pago de
 * Mercado Pago.
 *
 * Necesita la variable secreta MP_ACCESS_TOKEN en Cloudflare
 * (Settings → Variables and Secrets). Sin ella responde 503 y la tienda lo explica.
 */

import { OrderError, buildPreference, newOrderReference, priceOrder, readRequestedLines } from "../../../server/checkout.js";
import { createPreference } from "../../../server/mercadopago.js";
import { fail, json } from "../../../server/http.js";
import { openCheckoutOrder } from "../../../server/orders/order-api.js";

/**
 * @param {{ request: Request, env: import("../../../server/orders/order-api.js").OrderEnv }} context
 * @returns {Promise<Response>}
 */
export async function onRequestPost(context) {
  const { request, env } = context;
  const token = env.MP_ACCESS_TOKEN;
  if (typeof token !== "string" || token === "") {
    return fail("El pago en línea aún no está configurado en esta tienda.", 503);
  }

  /** @type {unknown} */
  let body;
  try {
    body = await request.json();
  } catch {
    return fail("La petición no es válida.", 400);
  }

  const origin = new URL(request.url).origin;
  try {
    const lines = readRequestedLines(body);
    // El catálogo se lee del propio sitio publicado: es la única fuente de precios.
    const catalogResponse = await env.ASSETS.fetch(new URL("/data/catalogo.json", origin));
    if (!catalogResponse.ok) {
      return fail("No se pudo leer el catálogo. Inténtalo en un momento.", 502);
    }
    const order = priceOrder(await catalogResponse.json(), lines);
    const reference = newOrderReference();
    const { checkoutUrl } = await createPreference(token, buildPreference(order, origin, reference), reference, env.MP_API_URL);
    // El pedido queda registrado «esperando pago»; si la base falla, el cobro sigue igual.
    await openCheckoutOrder(request, env, reference, order).catch((error) => console.error("[pago/crear] pedido no registrado", error));
    return json({ checkoutUrl, reference, totalCents: order.totalCents });
  } catch (error) {
    if (error instanceof OrderError) {
      return fail(error.message, 422);
    }
    console.error("[pago/crear]", error);
    return fail("Mercado Pago no respondió. Inténtalo de nuevo en un momento.", 502);
  }
}
