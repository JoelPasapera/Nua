// @ts-check

/**
 * @file Conciliación de un pago con su pedido.
 * Responsabilidad única: decidir qué le pasa a un pedido cuando Mercado Pago
 * informa de un pago. Función pura.
 *
 * Reglas:
 *   - Un pago solo marca el pedido como «pagado» si es de ese pedido (mismo
 *     código), en soles y por el monto exacto que calculó el servidor. Si no
 *     cuadra, el pedido queda en «revisar» con el motivo.
 *   - Un pedido puede recibir varios intentos de pago (uno rechazado y luego
 *     otro aprobado). Los avisos no siempre llegan en orden, así que un intento
 *     fallido que llega tarde nunca pisa al pago aprobado ya registrado.
 *   - Un segundo pago aprobado para el mismo pedido es un cobro doble: se
 *     avisa para devolver uno.
 *   - Un aviso repetido del mismo pago, sin cambios, no toca nada: lo que el
 *     dueño haya decidido a mano (entregar, cancelar) se respeta.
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
 * @property {string | null} [problem]                     Motivo de «revisar» ya anotado.
 * @property {{ id: string, status: string } | null} [payment]  Pago ya registrado en el pedido.
 */

/**
 * @typedef {Object} Reconciliation
 * @property {OrderStatus} status
 * @property {string | null} problem   Motivo para revisar, en palabras del dueño.
 * @property {boolean} matches         El pago es de este pedido y por el monto exacto.
 * @property {boolean} record          Este pago pasa a ser el pago registrado del pedido.
 */

/** Moneda en la que cobra la tienda. */
const CURRENCY = "PEN";

/** Estados de Mercado Pago que significan dinero devuelto o disputado. */
const REVERSED = new Set(["refunded", "charged_back"]);

/** Estados de Mercado Pago que aún pueden terminar en pago. */
const IN_PROGRESS = new Set(["pending", "in_process", "authorized"]);

/**
 * Cuánto «pesa» un estado al comparar dos pagos distintos del mismo pedido:
 * el dinero que se movió (aprobado, devuelto) importa más que un intento en
 * curso, y este más que uno fallido.
 * @param {string} status
 * @returns {number}
 */
function significance(status) {
  if (status === "approved" || REVERSED.has(status)) {
    return 3;
  }
  return IN_PROGRESS.has(status) ? 2 : 1;
}

/**
 * Efecto del primer pago del pedido, o de una novedad del pago ya registrado.
 * @param {OrderForReconcile} order
 * @param {PaymentSummary} payment
 * @param {boolean} matches
 * @returns {Reconciliation}
 */
function applyOwnPayment(order, payment, matches) {
  const currentProblem = order.problem ?? null;

  if (REVERSED.has(payment.status)) {
    return { status: "revisar", problem: `Mercado Pago informa el pago como «${payment.status}» (devuelto o en disputa).`, matches, record: true };
  }

  if (payment.status === "approved") {
    if (payment.currency !== undefined && payment.currency !== "" && payment.currency !== CURRENCY) {
      return { status: "revisar", problem: `El pago llegó en otra moneda (${payment.currency}), no en soles.`, matches: false, record: true };
    }
    if (payment.amountCents !== order.totalCents) {
      const problem = `Se pagó ${formatMoneyCents(payment.amountCents)} y el pedido es de ${formatMoneyCents(order.totalCents)}.`;
      return { status: "revisar", problem, matches, record: true };
    }
    // Un pedido ya entregado no retrocede; uno cancelado que recibe pago se revisa (puede tocar devolver).
    if (order.status === "entregado") {
      return { status: "entregado", problem: null, matches, record: true };
    }
    if (order.status === "cancelado") {
      return { status: "revisar", problem: "Llegó el pago de un pedido cancelado: entrégalo o devuelve el dinero.", matches, record: true };
    }
    return { status: "pagado", problem: null, matches, record: true };
  }

  // En curso, rechazado o cancelado en Mercado Pago: el pedido sigue como estaba
  // (el cliente puede volver a intentarlo) y se anota el intento.
  return { status: order.status, problem: currentProblem, matches, record: true };
}

/**
 * @param {OrderForReconcile} order
 * @param {PaymentSummary} payment
 * @returns {Reconciliation}
 */
export function reconcile(order, payment) {
  const sameOrder = payment.reference === order.reference;
  const matches = sameOrder && payment.amountCents === order.totalCents;
  const currentProblem = order.problem ?? null;
  /** @type {Reconciliation} */
  const unchanged = { status: order.status, problem: currentProblem, matches, record: false };

  if (!sameOrder) {
    return { ...unchanged, problem: `El pago ${payment.id} es de otro pedido (${payment.reference || "sin código"}).` };
  }

  const registered = order.payment ?? null;
  if (registered === null) {
    return applyOwnPayment(order, payment, matches);
  }

  if (registered.id === payment.id) {
    // Aviso repetido sin novedad: nada que hacer.
    return registered.status === payment.status ? unchanged : applyOwnPayment(order, payment, matches);
  }

  // Otro pago del mismo pedido.
  if (registered.status === "approved") {
    if (payment.status === "approved") {
      return {
        status: "revisar",
        problem: `Este pedido tiene dos pagos aprobados en Mercado Pago (operaciones ${registered.id} y ${payment.id}). Devuelve uno.`,
        matches,
        record: false,
      };
    }
    // Un intento fallido o en curso (o la devolución de otro cobro) no cambia el pago aprobado.
    return unchanged;
  }
  if (significance(payment.status) >= significance(registered.status)) {
    return applyOwnPayment(order, payment, matches);
  }
  return unchanged;
}
