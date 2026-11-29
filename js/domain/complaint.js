// @ts-check

/**
 * @file Hoja de reclamación del Libro de Reclamaciones virtual.
 * Responsabilidad única: definir los datos de una hoja (los del Anexo I del
 * Reglamento del Libro de Reclamaciones, D.S. 011-2011-PCM y sus
 * modificatorias), validarlos y convertirlos en texto. La usan el formulario
 * (validación inmediata) y el servidor (validación definitiva), así que las
 * reglas son las mismas en los dos lados.
 */

import { addBusinessDays, limaDate } from "./business-days.js";

/** Plazo de respuesta: 15 días hábiles improrrogables. */
export const RESPONSE_DAYS = 15;

/** @typedef {"reclamo" | "queja"} ComplaintKind */
/** @typedef {"DNI" | "CE" | "PASAPORTE" | "RUC"} DocType */
/** @typedef {"producto" | "servicio"} ItemType */
/** @typedef {"correo" | "domicilio"} ResponseChannel */

/** Definiciones que el reglamento exige mostrar en la hoja. */
export const KIND_DEFINITIONS = Object.freeze({
  reclamo: "Disconformidad relacionada a los productos o servicios.",
  queja: "Disconformidad no relacionada a los productos o servicios; o, malestar o descontento respecto a la atención al público.",
});

/** Leyendas obligatorias de la hoja. */
export const LEGAL_NOTES = Object.freeze([
  "La formulación del reclamo no impide acudir a otras vías de solución de controversias ni es requisito previo para interponer una denuncia ante el Indecopi.",
  `El proveedor deberá dar respuesta al reclamo o queja en un plazo no mayor a quince (${RESPONSE_DAYS}) días hábiles improrrogables.`,
]);

/** Aclaración que acompaña la constancia de envío. */
export const RECEIPT_NOTE = "La confirmación de registro de esta hoja expresa únicamente su recepción, no la aceptación de su contenido.";

/** Nombres legibles de cada documento. */
export const DOC_TYPES = Object.freeze({ DNI: "DNI", CE: "Carné de extranjería", PASAPORTE: "Pasaporte", RUC: "RUC" });

/** Reglas de cada documento de identidad. */
const DOC_PATTERNS = Object.freeze({
  DNI: /^\d{8}$/,
  CE: /^[A-Z0-9]{8,12}$/,
  PASAPORTE: /^[A-Z0-9]{6,12}$/,
  RUC: /^(10|15|17|20)\d{9}$/,
});

/** Longitud máxima de cada campo de texto. */
export const LIMITS = Object.freeze({
  consumerName: 120,
  address: 200,
  phone: 20,
  email: 120,
  guardianName: 120,
  itemDescription: 500,
  orderRef: 60,
  detail: 3000,
  request: 1500,
});

/**
 * Datos que escribe el consumidor.
 * @typedef {Object} ComplaintInput
 * @property {string} consumerName
 * @property {DocType} docType
 * @property {string} docNumber
 * @property {string} address
 * @property {string} phone
 * @property {string} email
 * @property {boolean} isMinor
 * @property {string} guardianName     Padre, madre o apoderado (si es menor de edad).
 * @property {ItemType} itemType
 * @property {number | null} amount    Monto reclamado en céntimos (opcional).
 * @property {string} itemDescription
 * @property {string} orderRef         N.° de pedido o fecha de compra (opcional).
 * @property {ComplaintKind} kind
 * @property {string} detail
 * @property {string} request          Pedido del consumidor.
 * @property {ResponseChannel} responseChannel
 */

/**
 * Hoja registrada.
 * @typedef {ComplaintInput & {
 *   id: number,
 *   number: string,
 *   createdAt: string,
 *   response: string | null,
 *   respondedAt: string | null,
 * }} Complaint
 */

/**
 * Datos del proveedor que encabezan la hoja.
 * @typedef {Object} ProviderInfo
 * @property {string} businessName   Razón social (o nombre, si es persona natural).
 * @property {string} tradeName      Nombre comercial.
 * @property {string} ruc
 * @property {string} address
 * @property {string} url
 */

/**
 * @typedef {{ ok: true, value: ComplaintInput } | { ok: false, errors: Record<string, string> }} ValidationResult
 */

/**
 * @param {unknown} value
 * @returns {string}
 */
function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Texto de una línea: sin saltos ni espacios repetidos.
 * @param {unknown} value
 * @returns {string}
 */
function line(value) {
  return text(value).replace(/\s+/g, " ");
}

/**
 * Texto de varias líneas: conserva los saltos, sin líneas en blanco de más.
 * @param {unknown} value
 * @returns {string}
 */
function paragraph(value) {
  return text(value).replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n");
}

/**
 * Monto en soles escrito por el consumidor ("12.90", "1 200,50", "S/ 30") → céntimos.
 * @param {unknown} value
 * @returns {number | null | undefined}  null si está vacío; undefined si no se entiende.
 */
export function parseAmount(value) {
  const raw = text(value).replace(/^S\/\s*/i, "").replace(/\s+/g, "");
  if (raw === "") {
    return null;
  }
  // "1.200,50" o "1,200.50": el último separador es el decimal si lo siguen 1 o 2 cifras.
  const match = /^(\d{1,3}(?:[.,]\d{3})*|\d+)(?:[.,](\d{1,2}))?$/.exec(raw);
  if (match === null) {
    return undefined;
  }
  const whole = Number(match[1].replace(/[.,]/g, ""));
  const decimals = match[2] === undefined ? 0 : Number(match[2].padEnd(2, "0"));
  const cents = whole * 100 + decimals;
  return cents <= 100_000_000 ? cents : undefined;
}

/**
 * Valida y normaliza lo que llega del formulario.
 * @param {unknown} raw
 * @returns {ValidationResult}
 */
export function validateComplaint(raw) {
  const data = typeof raw === "object" && raw !== null ? /** @type {Record<string, unknown>} */ (raw) : {};
  /** @type {Record<string, string>} */
  const errors = {};

  const docType = /** @type {DocType} */ (text(data.docType).toUpperCase());
  const docNumber = line(data.docNumber).toUpperCase().replace(/[\s-]/g, "");
  const isMinor = data.isMinor === true;
  const amount = parseAmount(data.amount);
  const itemType = text(data.itemType);
  const kind = text(data.kind);
  const responseChannel = text(data.responseChannel) || "correo";

  /** @type {ComplaintInput} */
  const value = {
    consumerName: line(data.consumerName),
    docType,
    docNumber,
    address: line(data.address),
    phone: line(data.phone),
    email: line(data.email).toLowerCase(),
    isMinor,
    guardianName: isMinor ? line(data.guardianName) : "",
    itemType: /** @type {ItemType} */ (itemType),
    amount: amount === undefined ? null : amount,
    itemDescription: paragraph(data.itemDescription),
    orderRef: line(data.orderRef),
    kind: /** @type {ComplaintKind} */ (kind),
    detail: paragraph(data.detail),
    request: paragraph(data.request),
    responseChannel: /** @type {ResponseChannel} */ (responseChannel),
  };

  if (value.consumerName.length < 3) {
    errors.consumerName = "Escribe tus nombres y apellidos.";
  }
  if (!(docType in DOC_PATTERNS)) {
    errors.docType = "Elige el tipo de documento.";
  } else if (!DOC_PATTERNS[docType].test(docNumber)) {
    errors.docNumber = docType === "DNI" ? "El DNI tiene 8 dígitos." : "Revisa el número de documento.";
  }
  if (value.address.length < 5) {
    errors.address = "Escribe tu domicilio.";
  }
  if (!/^\+?[\d\s()-]{6,20}$/.test(value.phone) || value.phone.replace(/\D/g, "").length < 6) {
    errors.phone = "Escribe un teléfono de contacto.";
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.email)) {
    errors.email = "Escribe un correo válido: ahí te llegará la copia y la respuesta.";
  }
  if (isMinor && value.guardianName.length < 3) {
    errors.guardianName = "Si eres menor de edad, escribe el nombre de tu padre, madre o apoderado.";
  }
  if (itemType !== "producto" && itemType !== "servicio") {
    errors.itemType = "Indica si es un producto o un servicio.";
  }
  if (amount === undefined) {
    errors.amount = "Escribe el monto en soles, por ejemplo 39.90 (o déjalo vacío).";
  }
  if (value.itemDescription.length < 3) {
    errors.itemDescription = "Indica qué producto o servicio contrataste.";
  }
  if (kind !== "reclamo" && kind !== "queja") {
    errors.kind = "Elige si es un reclamo o una queja.";
  }
  if (value.detail.length < 10) {
    errors.detail = "Cuéntanos qué pasó.";
  }
  if (value.request.length < 3) {
    errors.request = "Indica qué solución pides.";
  }
  if (responseChannel !== "correo" && responseChannel !== "domicilio") {
    errors.responseChannel = "Elige cómo quieres recibir la respuesta.";
  }
  if (data.accepted !== true) {
    errors.accepted = "Confirma que los datos son verdaderos y que aceptas su uso para atender tu reclamo.";
  }

  for (const [field, max] of Object.entries(LIMITS)) {
    const fieldValue = value[/** @type {keyof typeof LIMITS} */ (field)];
    if (fieldValue.length > max && errors[field] === undefined) {
      errors[field] = `Máximo ${max} caracteres.`;
    }
  }

  return Object.keys(errors).length === 0 ? { ok: true, value } : { ok: false, errors };
}

/**
 * Número correlativo de la hoja: "000012-2026".
 * @param {number} id
 * @param {string} createdAt  Instante ISO.
 * @returns {string}
 */
export function complaintNumber(id, createdAt) {
  return `${String(id).padStart(6, "0")}-${limaDate(new Date(createdAt)).slice(0, 4)}`;
}

/**
 * Fecha límite de respuesta (fecha de Lima "AAAA-MM-DD").
 * @param {string} createdAt  Instante ISO.
 * @returns {string}
 */
export function responseDueDate(createdAt) {
  return addBusinessDays(limaDate(new Date(createdAt)), RESPONSE_DAYS);
}

/**
 * "29/11/2026 13:58" en hora de Lima.
 * @param {string} iso
 * @returns {string}
 */
export function formatLimaDateTime(iso) {
  const shifted = new Date(new Date(iso).getTime() - 5 * 60 * 60 * 1000).toISOString();
  return `${shifted.slice(8, 10)}/${shifted.slice(5, 7)}/${shifted.slice(0, 4)} ${shifted.slice(11, 16)}`;
}

/**
 * "AAAA-MM-DD" → "DD/MM/AAAA".
 * @param {string} isoDate
 * @returns {string}
 */
export function formatDate(isoDate) {
  return `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}/${isoDate.slice(0, 4)}`;
}

/**
 * "S/ 39.90".
 * @param {number} cents
 * @returns {string}
 */
function soles(cents) {
  return `S/ ${(cents / 100).toFixed(2)}`;
}

/**
 * Secciones de la hoja como pares (título, filas). La usan el texto del correo,
 * la constancia que se imprime y el panel, así todos muestran lo mismo.
 * @param {Complaint} complaint
 * @param {ProviderInfo} provider
 * @returns {{ title: string, rows: [string, string][] }[]}
 */
export function complaintSections(complaint, provider) {
  /** @type {[string, string][]} */
  const consumer = [
    ["Nombres y apellidos", complaint.consumerName],
    ["Documento", `${DOC_TYPES[complaint.docType]} ${complaint.docNumber}`],
    ["Domicilio", complaint.address],
    ["Teléfono", complaint.phone],
    ["Correo electrónico", complaint.email],
  ];
  if (complaint.isMinor) {
    consumer.push(["Padre, madre o apoderado", complaint.guardianName]);
  }

  /** @type {[string, string][]} */
  const item = [
    ["Tipo", complaint.itemType === "producto" ? "Producto" : "Servicio"],
    ["Monto reclamado", complaint.amount === null ? "No indicado" : soles(complaint.amount)],
    ["Descripción", complaint.itemDescription],
  ];
  if (complaint.orderRef !== "") {
    item.push(["Pedido o fecha de compra", complaint.orderRef]);
  }

  /** @type {[string, string][]} */
  const providerRows = [
    ["Razón social", provider.businessName || "(por completar)"],
    ["Nombre comercial", provider.tradeName],
    ["RUC", provider.ruc || "(por completar)"],
    ["Dirección", provider.address || "(por completar)"],
    ["Sitio web", provider.url],
  ];

  return [
    { title: "Libro de Reclamaciones", rows: [["Hoja de reclamación N.°", complaint.number], ["Fecha", formatLimaDateTime(complaint.createdAt)]] },
    { title: "Proveedor", rows: providerRows },
    { title: "1. Identificación del consumidor reclamante", rows: consumer },
    { title: "2. Identificación del bien contratado", rows: item },
    {
      title: "3. Detalle de la reclamación y pedido del consumidor",
      rows: [
        ["Tipo", `${complaint.kind === "reclamo" ? "Reclamo" : "Queja"}: ${KIND_DEFINITIONS[complaint.kind]}`],
        ["Detalle", complaint.detail],
        ["Pedido", complaint.request],
        ["Respuesta por", complaint.responseChannel === "correo" ? `Correo electrónico (${complaint.email})` : `Domicilio (${complaint.address})`],
      ],
    },
    {
      title: "4. Observaciones y acciones adoptadas por el proveedor",
      rows: complaint.response === null
        ? [["Estado", `Pendiente. Respuesta a más tardar el ${formatDate(responseDueDate(complaint.createdAt))}.`]]
        : [["Fecha de respuesta", formatLimaDateTime(/** @type {string} */ (complaint.respondedAt))], ["Respuesta", complaint.response]],
    },
  ];
}

/**
 * La hoja completa en texto plano (para el correo).
 * @param {Complaint} complaint
 * @param {ProviderInfo} provider
 * @returns {string}
 */
export function complaintText(complaint, provider) {
  const blocks = complaintSections(complaint, provider).map((section) => {
    const rows = section.rows.map(([label, value]) => `${label}: ${value}`);
    return [section.title.toUpperCase(), ...rows].join("\n");
  });
  return [...blocks, LEGAL_NOTES.join("\n"), RECEIPT_NOTE].join("\n\n");
}
