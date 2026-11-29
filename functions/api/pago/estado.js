// @ts-check

/**
 * @file GET /api/pago/estado?id=<número de pago> (Cloudflare Pages Function).
 * Responsabilidad única: consultar a Mercado Pago el estado real de un pago.
 *
 * La tienda no confía en el «?pago=aprobado» de la dirección (cualquiera puede
 * escribirlo): siempre pregunta aquí antes de mostrar «Pago aprobado».
 */

import { getPayment } from "../../../server/mercadopago.js";
import { fail, json } from "../../../server/http.js";

/** @typedef {import("../../../server/http.js").PagesContext} PagesContext */

/**
 * @param {PagesContext} context
 * @returns {Promise<Response>}
 */
export async function onRequestGet(context) {
  const { request, env } = context;
  const token = env.MP_ACCESS_TOKEN;
  if (typeof token !== "string" || token === "") {
    return fail("El pago en línea aún no está configurado en esta tienda.", 503);
  }

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^\d{1,20}$/.test(id)) {
    return fail("Número de pago no válido.", 400);
  }

  try {
    const payment = await getPayment(token, id);
    // Solo se devuelve lo necesario para mostrar el resultado; nada del comprador.
    return json(payment);
  } catch (error) {
    console.error("[pago/estado]", error);
    const status = error instanceof Error && "status" in error && error.status === 404 ? 404 : 502;
    return fail(status === 404 ? "No se encontró ese pago." : "No se pudo consultar el pago. Inténtalo en un momento.", status);
  }
}
