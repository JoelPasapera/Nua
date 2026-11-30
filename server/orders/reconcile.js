// @ts-check

/**
 * @file Conciliación de un pago con su pedido.
 * Responsabilidad única: decidir el estado de un pedido según el pago que
 * informa Mercado Pago. Un pago solo marca el pedido como «pagado» si es del
 * mismo pedido (código) y por el monto exacto que calculó el servidor; si no
 * cuadra, el pedido queda en «revisar» con el motivo. Función pura.
 */

import { formatMoneyCents } from "./order-format.js";

/** @typedef {import("../../js/domain/order-status.js").OrderStatus} OrderStatus */
/** @typedef {import("../mercadopago.js").PaymentSummary} PaymentSummary */

/**
 * Lo que la conciliación necesita saber del pedido.
 * @typedef {Object} OrderForReconcile
 * @property {string} reference
 * @property {OrderStatus} status
 * @property {number} totalCents
 */

/**
 * @typedef {Object} Reconciliation
 * @property {OrderStatus} status
 * @property {string | null} problem   Motivo para revisar, en palabras del dueño.
 * @property {boolean} matches         El pago es de este pedido y por el monto exacto.
 */

/** Estados de Mercado Pago que significan dinero devuelto o disputado. */
const REVERSED = new Set(["refunded", "charged_back"]);

/** Estados de Mercado Pago que aún pueden terminar en pago. */
const IN_PROGRESS = new Set(["pending", "in_process", "authorized"]);

/**
 * @param {OrderForReconcile} order
 * @param {PaymentSummary} payment
 * @returns {Reconciliation}
 */
export function reconcile(order, payment) {
  const sameOrder = payment.reference === order.reference;
  const exactAmount = payment.amountCents === order.totalCents;
  const matches = sameOrder && exactAmount;

  if (!sameOrder) {
    return { status: order.status, problem: `El pago ${payment.id} es de otro pedido (${payment.reference || "sin código"}).`, matches };
  }

  if (REVERSED.has(payment.status)) {
    return { status: "revisar", problem: `Mercado Pago informa el pago como «${payment.status}» (devuelto o en disputa).`, matches };
  }

  if (payment.status === "approved") {
    if (!exactAmount) {
      const problem = `Se pagó ${formatMoneyCents(payment.amountCents)} y el pedido es de ${formatMoneyCents(order.totalCents)}.`;
      return { status: "revisar", problem, matches };
    }
    // Un pedido ya entregado no retrocede; uno cancelado que recibe pago se revisa (puede tocar devolver).
    if (order.status === "entregado") {
      return { status: "entregado", problem: null, matches };
    }
    if (order.status === "cancelado") {
      return { status: "revisar", problem: "Llegó el pago de un pedido cancelado: entrégalo o devuelve el dinero.", matches };
    }
    return { status: "pagado", problem: null, matches };
  }

  if (IN_PROGRESS.has(payment.status)) {
    return { status: order.status, problem: null, matches };
  }

  // Rechazado o cancelado en Mercado Pago: el cliente puede volver a intentarlo.
  return { status: order.status, problem: null, matches };
}
