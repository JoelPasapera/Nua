// @ts-check

/**
 * @file La lista del cliente («Mi lista»).
 * Responsabilidad única: resumir la lista (unidades y total) y convertirla en
 * texto para copiar o compartir por WhatsApp. Funciones puras, sin DOM.
 *
 * La tienda funciona como catálogo: no hay envíos, cupones ni pago en la web.
 * El cliente arma su lista y la envía (copiada o en captura) para hacer el pedido.
 */

import { formatMoney, pluralize } from "../lib/format.js";

/** @typedef {import("../types.js").ResolvedCartLine} ResolvedCartLine */
/** @typedef {import("../types.js").ListSummary} ListSummary */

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
 * Nombre de una línea con su variante: "Gel de ducha 500 ml (aroma Coco)".
 * @param {ResolvedCartLine} line
 * @returns {string}
 */
export function lineLabel(line) {
  if (line.product.variants.length < 2) {
    return line.product.name;
  }
  return `${line.product.name} (${line.product.variantName.toLowerCase()} ${line.variant.label})`;
}

/**
 * Texto de la lista, pensado para pegarlo en WhatsApp.
 * @param {readonly ResolvedCartLine[]} lines
 * @param {string} storeName
 * @param {Date} [now]
 * @returns {string}
 */
export function formatListText(lines, storeName, now = new Date()) {
  const summary = summarizeList(lines);
  const rows = lines.map((line) => `• ${line.qty} × ${lineLabel(line)}: ${formatMoney(line.lineTotal)}`);

  return [
    `Hola, quiero hacer este pedido en ${storeName}:`,
    "",
    ...rows,
    "",
    `Total: ${formatMoney(summary.total)} (${pluralize(summary.itemCount, "unidad", "unidades")})`,
    `Lista del ${formatListDate(now)}`,
  ].join("\n");
}
