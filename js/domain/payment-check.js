// @ts-check

/**
 * @file Comprobación del pago al volver de Mercado Pago.
 * Responsabilidad única: decidir si el pago que muestra la tienda corresponde
 * al pedido que el cliente abrió en este navegador y por el monto correcto, y
 * con qué productos se debe armar el mensaje de WhatsApp. Función pura.
 *
 * La comprobación definitiva la hace el servidor (server/orders/reconcile.js)
 * y la ve el dueño en el panel; esta evita que el mensaje de WhatsApp cuente
 * una lista distinta de la que se pagó.
 */

/**
 * @typedef {Object} PaymentFacts
 * @property {string} reference
 * @property {number} amountCents
 * @property {{ totalCents: number, matches: boolean } | null} order  Pedido conciliado por el servidor.
 */

/**
 * @typedef {Object} SavedCheckout
 * @property {string} reference
 * @property {number} totalCents
 */

/**
 * @typedef {Object} PaymentCheck
 * @property {"server" | "cart" | "none"} itemsFrom
 *   server: usar los productos que registró el servidor; cart: la lista actual
 *   coincide con lo pagado; none: solo citar el pago (sin lista).
 * @property {string | null} warning  Aviso para el cliente; null si todo cuadra.
 */

/**
 * @param {PaymentFacts} payment
 * @param {SavedCheckout | null} saved   Último cobro abierto en este navegador.
 * @param {number} cartTotalCents        Total de la lista actual.
 * @returns {PaymentCheck}
 */
export function checkPayment(payment, saved, cartTotalCents) {
  if (saved !== null && payment.reference !== saved.reference) {
    return { itemsFrom: "none", warning: "Este pago no corresponde a tu último pedido. Si pagaste otra cosa, escríbenos con el número de operación." };
  }
  if (payment.order !== null) {
    return payment.order.matches
      ? { itemsFrom: "server", warning: null }
      : { itemsFrom: "server", warning: "El monto pagado no coincide con el total del pedido. Lo revisaremos y te escribiremos." };
  }
  if (saved === null) {
    return { itemsFrom: "none", warning: "No encontramos este pedido en este navegador. Envíanos el número de operación y lo confirmamos." };
  }
  if (payment.amountCents !== saved.totalCents) {
    return { itemsFrom: "none", warning: "El monto pagado no coincide con el total del pedido. Lo revisaremos y te escribiremos." };
  }
  // Sin registro en el servidor: la lista actual solo se usa si suma exactamente lo pagado.
  return { itemsFrom: cartTotalCents === payment.amountCents ? "cart" : "none", warning: null };
}
