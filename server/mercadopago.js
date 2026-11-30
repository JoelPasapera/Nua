// @ts-check

/**
 * @file Cliente mínimo de Mercado Pago (lado servidor).
 * Responsabilidad única: crear preferencias de pago y consultar pagos con la
 * clave secreta (Access Token). Solo corre en Cloudflare: la clave nunca llega
 * al navegador.
 */

const API = "https://api.mercadopago.com";

/**
 * Resumen de un pago, con lo que la tienda necesita mostrar.
 * @typedef {Object} PaymentSummary
 * @property {string} id
 * @property {"approved" | "pending" | "in_process" | "rejected" | "cancelled" | "refunded" | "charged_back" | string} status
 * @property {string} statusDetail
 * @property {number} amountCents
 * @property {string} method        "yape", "visa", "pagoefectivo_atm"…
 * @property {string} reference     Código del pedido (NUA-…).
 * @property {string | null} approvedAt
 * @property {string} [currency]    "PEN"; vacío si Mercado Pago no lo informa.
 */

/** Error de Mercado Pago con su código HTTP. */
export class MercadoPagoError extends Error {
  /**
   * @param {string} message
   * @param {number} status
   */
  constructor(message, status) {
    super(message);
    this.name = "MercadoPagoError";
    this.status = status;
  }
}

/**
 * @param {string} token
 * @param {string} path
 * @param {RequestInit} [init]
 * @param {string} [base]  Dirección de la API (otra solo en pruebas locales: variable MP_API_URL).
 * @returns {Promise<unknown>}
 */
async function call(token, path, init = {}, base = API) {
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new MercadoPagoError(`Mercado Pago respondió ${response.status}: ${detail.slice(0, 300)}`, response.status);
  }
  return response.json();
}

/**
 * Crea la preferencia y devuelve la dirección de pago.
 * La clave de idempotencia evita cobros duplicados si la petición se repite.
 * @param {string} token
 * @param {Record<string, unknown>} preference
 * @param {string} idempotencyKey
 * @param {string} [base]
 * @returns {Promise<{ id: string, checkoutUrl: string }>}
 */
export async function createPreference(token, preference, idempotencyKey, base = API) {
  const created = /** @type {{ id?: unknown, init_point?: unknown }} */ (await call(token, "/checkout/preferences", {
    method: "POST",
    headers: { "X-Idempotency-Key": idempotencyKey },
    body: JSON.stringify(preference),
  }, base));
  if (typeof created.id !== "string" || typeof created.init_point !== "string") {
    throw new MercadoPagoError("Mercado Pago no devolvió la dirección de pago.", 502);
  }
  return { id: created.id, checkoutUrl: created.init_point };
}

/**
 * Consulta un pago por su número.
 * @param {string} token
 * @param {string} paymentId  Solo dígitos.
 * @param {string} [base]
 * @returns {Promise<PaymentSummary>}
 */
export async function getPayment(token, paymentId, base = API) {
  const payment = /** @type {Record<string, unknown>} */ (await call(token, `/v1/payments/${encodeURIComponent(paymentId)}`, {}, base));
  const amount = typeof payment.transaction_amount === "number" ? payment.transaction_amount : 0;
  return {
    id: String(payment.id ?? paymentId),
    status: typeof payment.status === "string" ? payment.status : "unknown",
    statusDetail: typeof payment.status_detail === "string" ? payment.status_detail : "",
    amountCents: Math.round(amount * 100),
    method: typeof payment.payment_method_id === "string" ? payment.payment_method_id : "",
    reference: typeof payment.external_reference === "string" ? payment.external_reference : "",
    approvedAt: typeof payment.date_approved === "string" ? payment.date_approved : null,
    currency: typeof payment.currency_id === "string" ? payment.currency_id : "",
  };
}
