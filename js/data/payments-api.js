// @ts-check

/**
 * @file Llamadas al servidor de pagos.
 * Responsabilidad única: pedir la dirección de pago de Mercado Pago y consultar
 * el estado de un pago, a través de las funciones de Cloudflare (/api/pago/…).
 * El navegador nunca habla con Mercado Pago con la clave secreta.
 */

/** @typedef {import("../types.js").CartLine} CartLine */

/**
 * @typedef {Object} PaymentStatus
 * @property {string} id
 * @property {string} status       "approved", "pending", "in_process", "rejected"…
 * @property {string} statusDetail
 * @property {number} amountCents
 * @property {string} method
 * @property {string} reference          Código del pedido; vacío si no se envió el código correcto.
 * @property {string | null} approvedAt
 * @property {PaidOrder | null} [order]  Pedido conciliado (solo si se envió su código).
 */

/**
 * Pedido de un pago, tal como lo registró el servidor.
 * @typedef {Object} PaidOrder
 * @property {string} reference
 * @property {string} status
 * @property {{ title: string, quantity: number, unitCents: number }[]} items
 * @property {number} totalCents
 * @property {boolean} matches   El pago es de este pedido y por el monto exacto.
 */

/** Error con un mensaje listo para mostrar. */
export class PaymentApiError extends Error {}

/**
 * @param {Response} response
 * @returns {Promise<never>}
 */
async function throwFrom(response) {
  if (response.status === 404 || response.status === 405) {
    // Sin funciones de Cloudflare (por ejemplo, abriendo la tienda en local).
    throw new PaymentApiError("El pago en línea solo funciona en la tienda publicada.");
  }
  let message = "No se pudo conectar con el pago en línea. Inténtalo de nuevo.";
  try {
    /** @type {{ error?: unknown }} */
    const body = await response.json();
    if (typeof body.error === "string") {
      message = body.error;
    }
  } catch {
    // Respuesta sin JSON: se queda el mensaje general.
  }
  throw new PaymentApiError(message);
}

/**
 * @param {readonly CartLine[]} lines
 * @param {string} reference  Código de pedido de la lista; el servidor lo usa si puede y devuelve el definitivo.
 * @returns {Promise<{ checkoutUrl: string, reference: string, totalCents: number }>}
 */
export async function createCheckout(lines, reference) {
  let response;
  try {
    response = await fetch("api/pago/crear", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reference, lines: lines.map(({ productId, variantId, qty }) => ({ productId, variantId, qty })) }),
    });
  } catch {
    throw new PaymentApiError("Sin conexión. Revisa tu internet e inténtalo de nuevo.");
  }
  if (!response.ok) {
    return throwFrom(response);
  }
  /** @type {{ checkoutUrl?: unknown, reference?: unknown, totalCents?: unknown }} */
  const body = await response.json();
  if (typeof body.checkoutUrl !== "string" || !body.checkoutUrl.startsWith("https://")) {
    throw new PaymentApiError("El pago en línea respondió algo inesperado. Inténtalo de nuevo.");
  }
  return {
    checkoutUrl: body.checkoutUrl,
    reference: typeof body.reference === "string" ? body.reference : "",
    totalCents: typeof body.totalCents === "number" ? body.totalCents : 0,
  };
}

/**
 * @param {string} paymentId
 * @param {string} [reference]  Código del pedido que se pagó (para recibir su detalle).
 * @returns {Promise<PaymentStatus>}
 */
export async function fetchPaymentStatus(paymentId, reference = "") {
  let response;
  try {
    const query = `id=${encodeURIComponent(paymentId)}${reference === "" ? "" : `&ref=${encodeURIComponent(reference)}`}`;
    response = await fetch(`api/pago/estado?${query}`, { cache: "no-store" });
  } catch {
    throw new PaymentApiError("Sin conexión: no pudimos confirmar tu pago. Recarga la página en un momento.");
  }
  if (!response.ok) {
    return throwFrom(response);
  }
  return /** @type {Promise<PaymentStatus>} */ (response.json());
}
