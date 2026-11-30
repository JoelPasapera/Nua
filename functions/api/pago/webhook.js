// @ts-check

/**
 * @file POST /api/pago/webhook (Cloudflare Pages Function).
 * Responsabilidad única: recibir el aviso de Mercado Pago cuando cambia un pago
 * y conciliarlo con su pedido, aunque el cliente nunca vuelva a la tienda.
 *
 * No se confía en el contenido del aviso: solo se toma el número de pago y se
 * consulta a Mercado Pago con la clave secreta. Un aviso falso, como mucho,
 * provoca una consulta. Siempre se responde 200 para que Mercado Pago no
 * reintente avisos que no son de pagos.
 */

import { applyPayment } from "../../../server/orders/order-api.js";
import { json, readSmallJson } from "../../../server/http.js";

/** Un aviso de Mercado Pago ocupa unos cientos de bytes; lo que pase de esto no lo es. */
const MAX_NOTICE_BYTES = 16 * 1024;

/**
 * Número de pago del aviso: viene en la dirección (?data.id= o ?id=&topic=payment)
 * o en el cuerpo ({ type: "payment", data: { id } }).
 * @param {URL} url
 * @param {unknown} body
 * @returns {string | null}
 */
export function paymentIdFromNotice(url, body) {
  const record = typeof body === "object" && body !== null ? /** @type {Record<string, unknown>} */ (body) : {};
  const type = String(record.type ?? record.topic ?? url.searchParams.get("type") ?? url.searchParams.get("topic") ?? "");
  if (type !== "payment") {
    return null;
  }
  const data = typeof record.data === "object" && record.data !== null ? /** @type {Record<string, unknown>} */ (record.data) : {};
  const id = String(data.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "");
  return /^\d{1,20}$/.test(id) ? id : null;
}

/**
 * @param {{ request: Request, env: import("../../../server/orders/order-api.js").OrderEnv }} context
 * @returns {Promise<Response>}
 */
export async function onRequestPost(context) {
  const { request, env } = context;
  // Algunos avisos llegan sin cuerpo (o no es JSON): entonces los datos van en la dirección.
  const body = (await readSmallJson(request, MAX_NOTICE_BYTES)) ?? null;
  const paymentId = paymentIdFromNotice(new URL(request.url), body);
  if (paymentId === null || typeof env.MP_ACCESS_TOKEN !== "string" || env.MP_ACCESS_TOKEN === "") {
    return json({ ok: true, ignored: true });
  }
  try {
    const result = await applyPayment(env, paymentId);
    return json({ ok: true, status: result.order?.status ?? null });
  } catch (error) {
    // Error temporal (Mercado Pago o la base): 500 hace que Mercado Pago reintente más tarde.
    console.error("[pago/webhook]", error);
    return json({ ok: false }, 500);
  }
}
