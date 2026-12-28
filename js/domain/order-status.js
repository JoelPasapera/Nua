// @ts-check

/**
 * @file Estados de un pedido.
 * Responsabilidad única: nombrar los estados, decir qué cambios puede hacer el
 * dueño a mano desde el panel y cómo se muestra cada uno. Lo usan el servidor
 * (para validar) y el panel (para pintar los botones), con las mismas reglas.
 *
 *   nuevo           llegó por WhatsApp o Yape; falta confirmar el pago.
 *   esperando_pago  se abrió el cobro en Mercado Pago; aún no se paga.
 *   pagado          pago confirmado (por Mercado Pago o a mano); falta entregar.
 *   revisar         llegó un pago que no cuadra (monto distinto, reembolso…).
 *   entregado       listo.
 *   cancelado       no sigue.
 */

/** @typedef {"nuevo" | "esperando_pago" | "pagado" | "revisar" | "entregado" | "cancelado"} OrderStatus */
/** @typedef {"whatsapp" | "yape" | "mercadopago"} OrderChannel */

/** @type {readonly OrderStatus[]} */
export const ORDER_STATUSES = Object.freeze(["nuevo", "esperando_pago", "pagado", "revisar", "entregado", "cancelado"]);

/** Etiquetas para el panel. */
export const STATUS_LABELS = Object.freeze({
  nuevo: "Nuevo: confirmar pago",
  esperando_pago: "Esperando pago en línea",
  pagado: "Pagado: por entregar",
  revisar: "Revisar el pago",
  entregado: "Entregado",
  cancelado: "Cancelado",
});

/** Cómo llegó el pedido. */
export const CHANNEL_LABELS = Object.freeze({
  whatsapp: "WhatsApp",
  yape: "Yape + WhatsApp",
  mercadopago: "Mercado Pago",
});

/** Cómo se nombra cada estado de un pago de Mercado Pago. */
export const PAYMENT_STATUS_LABELS = Object.freeze({
  approved: "aprobado",
  pending: "pendiente",
  in_process: "en proceso",
  rejected: "rechazado",
  cancelled: "cancelado",
  refunded: "devuelto",
  charged_back: "contracargo",
});

/**
 * Nombre de un estado de pago; si Mercado Pago envía uno desconocido, se deja tal cual.
 * @param {string} status
 * @returns {string}
 */
export function paymentStatusLabel(status) {
  return PAYMENT_STATUS_LABELS[/** @type {keyof typeof PAYMENT_STATUS_LABELS} */ (status)] ?? status;
}

/** Estados que piden una acción del dueño (cuentan en el número del botón «Pedidos»). */
export const NEEDS_ACTION = Object.freeze(new Set(/** @type {OrderStatus[]} */ (["nuevo", "pagado", "revisar"])));

/**
 * Cambios que el dueño puede hacer a mano desde cada estado.
 * («esperando_pago» solo lo pone el servidor al abrir un cobro.)
 * @type {Readonly<Record<OrderStatus, readonly OrderStatus[]>>}
 */
export const MANUAL_TRANSITIONS = Object.freeze({
  nuevo: ["pagado", "entregado", "cancelado"],
  esperando_pago: ["pagado", "cancelado"],
  pagado: ["entregado", "cancelado"],
  revisar: ["pagado", "entregado", "cancelado"],
  entregado: ["pagado"],
  cancelado: ["nuevo"],
});

/** Texto del botón que lleva a cada estado. */
export const ACTION_LABELS = Object.freeze({
  nuevo: "Reabrir",
  esperando_pago: "Esperar pago",
  pagado: "Marcar pagado",
  revisar: "Marcar para revisar",
  entregado: "Marcar entregado",
  cancelado: "Cancelar",
});

/**
 * @param {unknown} value
 * @returns {value is OrderStatus}
 */
export function isOrderStatus(value) {
  return typeof value === "string" && /** @type {readonly string[]} */ (ORDER_STATUSES).includes(value);
}

/**
 * ¿Puede el dueño pasar el pedido de `from` a `to`?
 * @param {OrderStatus} from
 * @param {OrderStatus} to
 * @returns {boolean}
 */
export function canTransition(from, to) {
  return MANUAL_TRANSITIONS[from].includes(to);
}
