// @ts-check

/**
 * @file POST /api/pago/crear (Cloudflare Pages Function).
 * Responsabilidad única: recibir la lista del cliente (y el código de pedido
 * que ya le dio la tienda), ponerle precio con el catálogo publicado, registrar
 * el pedido y devolver la dirección de pago de Mercado Pago.
 *
 * Necesita la variable secreta MP_ACCESS_TOKEN en Cloudflare
 * (Settings → Variables and Secrets). Sin ella responde 503 y la tienda lo explica.
 */

import { OrderError, buildPreference, newOrderReference, priceOrder, readRequestedLines } from "../../../server/checkout.js";
import { createPreference } from "../../../server/mercadopago.js";
import { fail, json, readSmallJson } from "../../../server/http.js";
import { MAX_BODY_BYTES, chooseCheckoutReference, openCheckoutOrder, withinOrderLimit } from "../../../server/orders/order-api.js";
import { loadMaxPerLine } from "../../../server/site-assets.js";

/**
 * Huella del contenido de una preferencia, para la clave de idempotencia:
 * repetir la misma petición (doble toque, reintento) devuelve el mismo cobro,
 * y una lista distinta nunca choca con la clave de otra.
 * @param {Record<string, unknown>} preference
 * @returns {Promise<string>}
 */
async function preferenceKey(preference) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(preference)));
  return [...new Uint8Array(digest)].slice(0, 16).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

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

  const body = await readSmallJson(request, MAX_BODY_BYTES);
  if (body === undefined) {
    return fail("La petición no es válida.", 400);
  }

  const origin = new URL(request.url).origin;
  try {
    // Cada cobro abre una preferencia en Mercado Pago y un pedido: se limita por persona, como los pedidos.
    // El límite se apoya en el registro de pedidos; si la base falla no se puede contar, y el cobro sigue igual.
    const allowed = await withinOrderLimit(request, env, new Date()).catch((error) => {
      console.error("[pago/crear] límite no comprobado", error);
      return true;
    });
    if (!allowed) {
      return fail("Demasiados intentos seguidos. Inténtalo más tarde.", 429);
    }
    const lines = readRequestedLines(body);
    // El catálogo se lee del propio sitio publicado: es la única fuente de precios. Con él se pide
    // el máximo de unidades por línea que fija la tienda, para aceptar lo mismo que ella deja armar.
    const [catalogResponse, maxPerLine] = await Promise.all([
      env.ASSETS.fetch(new URL("/data/catalogo.json", origin)),
      loadMaxPerLine(env, origin),
    ]);
    if (!catalogResponse.ok) {
      return fail("No se pudo leer el catálogo. Inténtalo en un momento.", 502);
    }
    const order = priceOrder(await catalogResponse.json(), lines, new Date(), { maxPerLine });
    // El mismo código que la lista del cliente, si puede ser (ver chooseCheckoutReference).
    const proposed = typeof body === "object" && body !== null ? /** @type {Record<string, unknown>} */ (body).reference : undefined;
    // Sin base no se sabe si el código propuesto ya es de un pedido cerrado: se cobra con uno nuevo, que nunca choca.
    const reference = await chooseCheckoutReference(env, proposed, order).catch((error) => {
      console.error("[pago/crear] código no comprobado", error);
      return newOrderReference();
    });
    const preference = buildPreference(order, origin, reference);
    const { checkoutUrl } = await createPreference(token, preference, await preferenceKey(preference), env.MP_API_URL);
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
