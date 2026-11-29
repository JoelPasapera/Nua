// @ts-check

/**
 * @file Correos del Libro de Reclamaciones.
 * Responsabilidad única: redactar los tres correos: la copia de la hoja para
 * el consumidor, el aviso al dueño de la tienda y la respuesta al consumidor.
 * Funciones puras: devuelven mensajes listos para smtp-socket.js.
 */

import { complaintText, formatDate, responseDueDate } from "../../js/domain/complaint.js";
import { STORE_NAME } from "../../js/domain/seo-text.js";

/** @typedef {import("../../js/domain/complaint.js").Complaint} Complaint */
/** @typedef {import("../../js/domain/complaint.js").ProviderInfo} ProviderInfo */
/** @typedef {Omit<import("../mail/mime.js").MailMessage, "from">} OutgoingMail */

/**
 * Copia de la hoja para el consumidor (el reglamento exige enviársela).
 * @param {Complaint} complaint
 * @param {ProviderInfo} provider
 * @param {string} ownerEmail
 * @returns {OutgoingMail}
 */
export function consumerCopy(complaint, provider, ownerEmail) {
  const kind = complaint.kind === "reclamo" ? "reclamo" : "queja";
  return {
    fromName: `${STORE_NAME} · Libro de Reclamaciones`,
    to: [complaint.email],
    replyTo: ownerEmail === "" ? undefined : ownerEmail,
    subject: `Hoja de reclamación N.° ${complaint.number} registrada`,
    text: [
      `Hola, ${complaint.consumerName}:`,
      "",
      `Registramos tu ${kind} en el Libro de Reclamaciones de ${STORE_NAME}. Esta es tu copia.`,
      `Te responderemos a más tardar el ${formatDate(responseDueDate(complaint.createdAt))}.`,
      "",
      complaintText(complaint, provider),
    ].join("\n"),
  };
}

/**
 * Aviso al dueño de la tienda de que llegó una hoja nueva.
 * @param {Complaint} complaint
 * @param {ProviderInfo} provider
 * @param {string} ownerEmail
 * @returns {OutgoingMail}
 */
export function ownerNotice(complaint, provider, ownerEmail) {
  const kind = complaint.kind === "reclamo" ? "Reclamo" : "Queja";
  return {
    fromName: `${STORE_NAME} · Libro de Reclamaciones`,
    to: [ownerEmail],
    replyTo: complaint.email,
    subject: `${kind} N.° ${complaint.number}: responde antes del ${formatDate(responseDueDate(complaint.createdAt))}`,
    text: [
      `Llegó una hoja nueva al Libro de Reclamaciones (${kind.toLowerCase()}).`,
      `Plazo legal: 15 días hábiles, hasta el ${formatDate(responseDueDate(complaint.createdAt))}.`,
      `Respóndela desde el panel: ${provider.url}admin → Reclamos.`,
      "",
      complaintText(complaint, provider),
    ].join("\n"),
  };
}

/**
 * Respuesta del proveedor al consumidor.
 * @param {Complaint} complaint  Ya con la respuesta guardada.
 * @param {ProviderInfo} provider
 * @param {string} ownerEmail
 * @returns {OutgoingMail}
 */
export function responseMail(complaint, provider, ownerEmail) {
  return {
    fromName: STORE_NAME,
    to: [complaint.email],
    replyTo: ownerEmail === "" ? undefined : ownerEmail,
    subject: `Respuesta a tu hoja de reclamación N.° ${complaint.number}`,
    text: [
      `Hola, ${complaint.consumerName}:`,
      "",
      complaint.response ?? "",
      "",
      `— ${provider.businessName || STORE_NAME}`,
      "",
      "Copia de la hoja con la respuesta:",
      "",
      complaintText(complaint, provider),
    ].join("\n"),
  };
}
