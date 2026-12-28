// @ts-check

/**
 * @file Copia de los pedidos como libro de Excel.
 * Responsabilidad única: convertir los pedidos registrados en las hojas de un
 * libro: una fila por pedido, una fila por producto pedido y una hoja que
 * dice de cuándo es la copia y cómo cuidarla.
 *
 * Los pedidos viven en la base de datos de la tienda (Cloudflare D1). Esta
 * copia es lo que le queda al dueño si esa base se pierde, y lo que usa para
 * sus cuentas: ventas por mes, por producto o por canal.
 *
 * Las fechas van como texto "AAAA-MM-DD" (hora de Lima): se ordenan bien y no
 * se confunden entre día/mes y mes/día al abrir el archivo en otro equipo.
 * Funciones puras: se prueban en Node.
 */

import { limaDate, limaTime } from "../../domain/lima-date.js";
import { CHANNEL_LABELS, STATUS_LABELS, paymentStatusLabel } from "../../domain/order-status.js";

/** @typedef {import("../../data/orders-api.js").OrderView} OrderView */
/** @typedef {import("../import/xlsx-writer.js").CellValue} CellValue */
/** @typedef {import("../import/xlsx-writer.js").SheetSpec} SheetSpec */

const ORDER_HEADERS = Object.freeze([
  "Código", "Fecha", "Hora", "Canal", "Estado", "Productos", "Unidades", "Total (S/)",
  "Yape a nombre de", "Pago en línea", "Monto pagado (S/)", "N.° de operación", "Medio de pago", "Pago aprobado",
  "Aviso", "Último cambio",
]);
const ORDER_WIDTHS = Object.freeze([13, 11, 7, 17, 24, 10, 10, 11, 24, 14, 17, 18, 14, 17, 50, 17]);
/** Columnas de dinero de la hoja «Pedidos»: Total y Monto pagado. */
const ORDER_MONEY = new Set([7, 10]);

const ITEM_HEADERS = Object.freeze([
  "Código de pedido", "Fecha", "Estado", "Producto", "Cantidad", "Precio unitario (S/)", "Importe (S/)", "Código de producto",
]);
const ITEM_WIDTHS = Object.freeze([16, 11, 24, 54, 9, 18, 13, 22]);
/** Columnas de dinero de la hoja «Productos pedidos»: Precio unitario e Importe. */
const ITEM_MONEY = new Set([5, 6]);

/** Lo que el dueño debe saber de los datos personales que lleva la copia. */
const CARE_NOTE = "Esta copia lleva el nombre con el que cada cliente dijo yapear. Guárdala en un lugar seguro, no la compartas "
  + "y bórrala cuando ya no la necesites: la tienda borra ese nombre de sus pedidos a los dos años.";

/**
 * "2026-12-10 17:06", en hora de Lima.
 * @param {string} iso  Instante en ISO (UTC), como lo guarda el servidor.
 * @returns {string}
 */
function limaDateTime(iso) {
  const instant = new Date(iso);
  return `${limaDate(instant)} ${limaTime(instant)}`;
}

/**
 * Unidades de un pedido, sumando todas sus líneas.
 * @param {OrderView} order
 * @returns {number}
 */
function unitsOf(order) {
  let units = 0;
  for (const item of order.items) {
    units += item.quantity;
  }
  return units;
}

/**
 * Una fila por pedido.
 * @param {readonly OrderView[]} orders
 * @returns {CellValue[][]}  Con el encabezado en la primera fila.
 */
export function orderRows(orders) {
  /** @type {CellValue[][]} */
  const rows = [[...ORDER_HEADERS]];

  for (const order of orders) {
    const created = new Date(order.createdAt);
    const payment = order.payment;
    rows.push([
      order.reference,
      limaDate(created),
      limaTime(created),
      CHANNEL_LABELS[order.channel],
      STATUS_LABELS[order.status],
      order.items.length,
      unitsOf(order),
      order.totalCents / 100,
      order.payerName,
      payment === null ? null : paymentStatusLabel(payment.status),
      payment === null ? null : payment.amountCents / 100,
      payment === null ? null : payment.id,
      payment === null ? null : payment.method,
      payment === null || payment.approvedAt === null ? null : limaDateTime(payment.approvedAt),
      order.problem,
      limaDateTime(order.updatedAt),
    ]);
  }
  return rows;
}

/**
 * Una fila por producto pedido: con ella se suman las ventas por producto.
 * @param {readonly OrderView[]} orders
 * @returns {CellValue[][]}  Con el encabezado en la primera fila.
 */
export function orderItemRows(orders) {
  /** @type {CellValue[][]} */
  const rows = [[...ITEM_HEADERS]];

  for (const order of orders) {
    const date = limaDate(new Date(order.createdAt));
    for (const item of order.items) {
      rows.push([
        order.reference,
        date,
        STATUS_LABELS[order.status],
        item.title,
        item.quantity,
        item.unitCents / 100,
        (item.unitCents * item.quantity) / 100,
        item.id,
      ]);
    }
  }
  return rows;
}

/**
 * La hoja que explica la copia: de cuándo es, qué abarca y cómo cuidarla.
 * @param {readonly OrderView[]} orders
 * @param {Date} now
 * @param {string} storeName
 * @returns {CellValue[][]}
 */
function aboutRows(orders, now, storeName) {
  /** @type {CellValue[][]} */
  const rows = [
    ["Dato", "Valor"],
    ["Tienda", storeName],
    ["Copia hecha el", `${limaDate(now)} ${limaTime(now)} (hora de Lima)`],
    ["Pedidos en la copia", orders.length],
  ];

  if (orders.length > 0) {
    const dates = orders.map((order) => limaDate(new Date(order.createdAt))).sort();
    rows.push(["Del", dates[0]]);
    rows.push(["Al", dates[dates.length - 1]]);
  }
  rows.push(["Fechas y horas", "En hora de Lima, escritas AAAA-MM-DD para que se ordenen bien."]);
  rows.push(["Datos personales", CARE_NOTE]);
  return rows;
}

/**
 * El libro completo de la copia de pedidos.
 * @param {readonly OrderView[]} orders  Del más reciente al más antiguo, como los entrega el servidor.
 * @param {Date} now
 * @param {string} storeName
 * @returns {SheetSpec[]}
 */
export function ordersWorkbook(orders, now, storeName) {
  return [
    { name: "Pedidos", rows: orderRows(orders), widths: ORDER_WIDTHS, moneyColumns: ORDER_MONEY },
    { name: "Productos pedidos", rows: orderItemRows(orders), widths: ITEM_WIDTHS, moneyColumns: ITEM_MONEY },
    { name: "Sobre esta copia", rows: aboutRows(orders, now, storeName), widths: [22, 110] },
  ];
}

/**
 * Nombre del archivo de la copia: lleva la fecha de Lima del día en que se hace.
 * @param {Date} now
 * @returns {string}
 */
export function ordersBackupName(now) {
  return `pedidos-nua-${limaDate(now)}.xlsx`;
}
