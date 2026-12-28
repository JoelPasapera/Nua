// @ts-check

/**
 * @file Copia del Libro de Reclamaciones como libro de Excel.
 * Responsabilidad única: convertir las hojas de reclamación registradas en
 * una hoja de cálculo con una fila por hoja y todos sus datos, más otra hoja
 * que dice de cuándo es la copia y cómo cuidarla.
 *
 * El reglamento obliga a conservar las hojas; viven en la base de datos de la
 * tienda (Cloudflare D1) y esta copia es lo que le queda al dueño si esa base
 * se pierde, o lo que entrega si el Indecopi se las pide.
 *
 * Funciones puras: se prueban en Node.
 */

import { DOC_TYPES } from "../../domain/complaint.js";
import { limaDate, limaTime } from "../../domain/lima-date.js";

/** @typedef {import("../../data/complaints-api.js").ComplaintWithDue} ComplaintWithDue */
/** @typedef {import("../import/xlsx-writer.js").CellValue} CellValue */
/** @typedef {import("../import/xlsx-writer.js").SheetSpec} SheetSpec */

const HEADERS = Object.freeze([
  "N.° de hoja", "Fecha", "Hora", "Tipo", "Nombres y apellidos", "Documento", "N.° de documento", "Domicilio", "Teléfono", "Correo",
  "Menor de edad", "Padre, madre o apoderado", "Bien contratado", "Monto reclamado (S/)", "Descripción del bien", "Pedido o fecha de compra",
  "Detalle", "Pedido del consumidor", "Responder por", "Vence", "Estado", "Respondida el", "Respuesta",
]);
const WIDTHS = Object.freeze([14, 11, 7, 10, 30, 20, 16, 36, 14, 30, 9, 30, 12, 13, 40, 22, 70, 50, 13, 11, 12, 17, 70]);
/** Columna de dinero: Monto reclamado. */
const MONEY = new Set([13]);

/** Lo que el dueño debe saber de los datos personales que lleva la copia. */
const CARE_NOTE = "Esta copia lleva los datos personales de quienes llenaron el Libro de Reclamaciones (nombre, documento, domicilio, teléfono y correo). "
  + "Guárdala en un lugar seguro y no la compartas: solo sirve para atender los reclamos y para mostrarla a la autoridad si la pide.";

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
 * Una fila por hoja de reclamación.
 * @param {readonly ComplaintWithDue[]} complaints
 * @returns {CellValue[][]}  Con el encabezado en la primera fila.
 */
export function complaintRows(complaints) {
  /** @type {CellValue[][]} */
  const rows = [[...HEADERS]];

  for (const complaint of complaints) {
    const created = new Date(complaint.createdAt);
    const answered = complaint.response !== null;
    rows.push([
      complaint.number,
      limaDate(created),
      limaTime(created),
      complaint.kind === "reclamo" ? "Reclamo" : "Queja",
      complaint.consumerName,
      DOC_TYPES[complaint.docType],
      complaint.docNumber,
      complaint.address,
      complaint.phone,
      complaint.email,
      complaint.isMinor ? "Sí" : "No",
      complaint.isMinor ? complaint.guardianName : null,
      complaint.itemType === "producto" ? "Producto" : "Servicio",
      complaint.amount === null ? null : complaint.amount / 100,
      complaint.itemDescription,
      complaint.orderRef,
      complaint.detail,
      complaint.request,
      complaint.responseChannel === "correo" ? "Correo" : "Domicilio",
      complaint.dueDate,
      answered ? "Respondida" : "Pendiente",
      complaint.respondedAt === null ? null : limaDateTime(complaint.respondedAt),
      complaint.response,
    ]);
  }
  return rows;
}

/**
 * La hoja que explica la copia: de cuándo es, qué abarca y cómo cuidarla.
 * @param {readonly ComplaintWithDue[]} complaints
 * @param {Date} now
 * @param {string} storeName
 * @returns {CellValue[][]}
 */
function aboutRows(complaints, now, storeName) {
  const pending = complaints.filter((complaint) => complaint.response === null).length;
  /** @type {CellValue[][]} */
  const rows = [
    ["Dato", "Valor"],
    ["Tienda", storeName],
    ["Copia hecha el", `${limaDate(now)} ${limaTime(now)} (hora de Lima)`],
    ["Hojas en la copia", complaints.length],
    ["Por responder", pending],
  ];

  if (complaints.length > 0) {
    const dates = complaints.map((complaint) => limaDate(new Date(complaint.createdAt))).sort();
    rows.push(["Del", dates[0]]);
    rows.push(["Al", dates[dates.length - 1]]);
  }
  rows.push(["Fechas y horas", "En hora de Lima, escritas AAAA-MM-DD para que se ordenen bien."]);
  rows.push(["Datos personales", CARE_NOTE]);
  return rows;
}

/**
 * El libro completo de la copia del Libro de Reclamaciones.
 * @param {readonly ComplaintWithDue[]} complaints  De la más reciente a la más antigua, como las entrega el servidor.
 * @param {Date} now
 * @param {string} storeName
 * @returns {SheetSpec[]}
 */
export function complaintsWorkbook(complaints, now, storeName) {
  return [
    { name: "Reclamos", rows: complaintRows(complaints), widths: WIDTHS, moneyColumns: MONEY },
    { name: "Sobre esta copia", rows: aboutRows(complaints, now, storeName), widths: [22, 110] },
  ];
}

/**
 * Nombre del archivo de la copia: lleva la fecha de Lima del día en que se hace.
 * @param {Date} now
 * @returns {string}
 */
export function complaintsBackupName(now) {
  return `reclamos-nua-${limaDate(now)}.xlsx`;
}
