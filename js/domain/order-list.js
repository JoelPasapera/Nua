// @ts-check

/**
 * @file La lista del cliente («Mi lista»).
 * Responsabilidad única: resumir la lista (unidades y total) y convertirla en
 * texto para copiar o compartir por WhatsApp. Funciones puras, sin DOM.
 *
 * El cliente arma su lista y la envía por WhatsApp (o copiada, o en captura).
 * Si pagó con Yape, el texto lo dice para que la tienda busque el pago.
 */

import { formatMoney, pluralize } from "../lib/format.js";

/** @typedef {import("../types.js").ResolvedCartLine} ResolvedCartLine */
/** @typedef {import("../types.js").ListSummary} ListSummary */

/**
 * Pago con Yape directo al celular de la tienda (lo confirma la tienda con la captura).
 * @typedef {Object} YapeNote
 * @property {"Yape"} method
 * @property {string} payerName  Nombre con el que pagó (puede ir vacío).
 */

/**
 * Pago en línea ya verificado con Mercado Pago.
 * @typedef {Object} OnlineNote
 * @property {"Mercado Pago"} method
 * @property {"approved" | "pending"} status
 * @property {string} operation    Número de operación de Mercado Pago.
 * @property {string} reference    Código del pedido (NUA-…); vacío si no se pudo confirmar.
 * @property {number} amountCents  Monto aprobado.
 */

/**
 * Pago ya hecho por el cliente, para mencionarlo en el pedido.
 * @typedef {YapeNote | OnlineNote} PaymentNote
 */

const MONTHS = Object.freeze([
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]);

/**
 * @param {readonly ResolvedCartLine[]} lines
 * @returns {ListSummary}
 */
export function summarizeList(lines) {
  let itemCount = 0;
  let total = 0;
  for (const line of lines) {
    itemCount += line.qty;
    total += line.lineTotal;
  }
  return { itemCount, total };
}

/**
 * "28 de noviembre de 2026"
 * @param {Date} date
 * @returns {string}
 */
export function formatListDate(date) {
  return `${date.getDate()} de ${MONTHS[date.getMonth()]} de ${date.getFullYear()}`;
}

/**
 * Nombre de una línea con su variante: "Head & Shoulders (Hidratación)". Va solo el
 * nombre de la variante, sin «tipo» o «aroma» delante: en la cotización y en la
 * lista se lee mejor y así lo nombra el negocio.
 * @param {ResolvedCartLine} line
 * @returns {string}
 */
export function lineLabel(line) {
  if (line.product.variants.length < 2) {
    return line.product.name;
  }
  return `${line.product.name} (${line.variant.label})`;
}

/**
 * Líneas que cuentan el pago ya hecho.
 * @param {PaymentNote} payment
 * @param {number} total
 * @returns {string[]}
 */
function paymentLines(payment, total) {
  if (payment.method === "Mercado Pago") {
    const state = payment.status === "approved" ? "aprobado" : "pendiente";
    // Sin código de pedido (no se pudo confirmar cuál es) basta el número de operación.
    const order = payment.reference === "" ? "" : `, pedido ${payment.reference}`;
    return [
      "",
      `Pago: ${state} en Mercado Pago por ${formatMoney(payment.amountCents)} (operación N.º ${payment.operation}${order}).`,
    ];
  }
  const payer = payment.payerName.trim();
  return [
    "",
    `Pago: yapeé ${formatMoney(total)}${payer === "" ? "" : ` a nombre de ${payer}`}.`,
    "Te envío la captura del pago.",
  ];
}

/**
 * Texto de la lista, pensado para enviarlo por WhatsApp.
 * @param {readonly ResolvedCartLine[]} lines
 * @param {string} storeName
 * @param {Date} [now]
 * @param {PaymentNote | null} [payment]  Si ya pagó, se añade al final.
 * @param {string} [reference]  Código del pedido (NUA-…) registrado en la tienda.
 * @returns {string}
 */
export function formatListText(lines, storeName, now = new Date(), payment = null, reference = "") {
  const summary = summarizeList(lines);
  const rows = lines.map((line) => `• ${line.qty} × ${lineLabel(line)}: ${formatMoney(line.lineTotal)}`);

  return [
    `Hola, quiero hacer este pedido en ${storeName}:`,
    ...(reference === "" ? [] : [`Pedido ${reference}`]),
    "",
    ...rows,
    "",
    `Total: ${formatMoney(summary.total)} (${pluralize(summary.itemCount, "unidad", "unidades")})`,
    `Lista del ${formatListDate(now)}`,
    ...(payment === null ? [] : paymentLines(payment, summary.total)),
  ].join("\n");
}

/**
 * Producto de un pedido tal como lo guardó el servidor (con el precio que se cobró).
 * @typedef {Object} ChargedItem
 * @property {string} title
 * @property {number} quantity
 * @property {number} unitCents
 */

/**
 * Texto de un pedido ya pagado en línea, armado con lo que registró el servidor
 * (no con la lista actual del navegador, que pudo cambiar después de pagar).
 * @param {readonly ChargedItem[]} items
 * @param {number} totalCents
 * @param {OnlineNote} payment
 * @param {string} storeName
 * @param {Date} [now]
 * @returns {string}
 */
export function formatPaidOrderText(items, totalCents, payment, storeName, now = new Date()) {
  const units = items.reduce((sum, item) => sum + item.quantity, 0);
  return [
    `Hola, pagué este pedido en ${storeName}:`,
    "",
    ...items.map((item) => `• ${item.quantity} × ${item.title}: ${formatMoney(item.unitCents * item.quantity)}`),
    "",
    `Total: ${formatMoney(totalCents)} (${pluralize(units, "unidad", "unidades")})`,
    `Lista del ${formatListDate(now)}`,
    ...paymentLines(payment, totalCents),
  ].join("\n");
}

/**
 * Mensaje que solo cita el pago (cuando no se puede confirmar qué productos se
 * pagaron): la tienda lo busca por número de operación y código de pedido.
 * @param {OnlineNote} payment
 * @param {string} storeName
 * @returns {string}
 */
export function formatPaymentOnlyText(payment, storeName) {
  return [
    `Hola, hice un pago en ${storeName}.`,
    ...paymentLines(payment, payment.amountCents),
    "¿Me confirman el pedido?",
  ].join("\n");
}
