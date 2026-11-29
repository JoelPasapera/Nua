// @ts-check

/**
 * @file Mensajes de correo (RFC 5322 / MIME) en texto plano UTF-8.
 * Responsabilidad única: armar los bytes de un correo listo para enviar por
 * SMTP: cabeceras codificadas (tildes y ñ incluidas), cuerpo en base64 con
 * líneas de 76 caracteres y fin de línea CRLF. Funciones puras.
 */

/**
 * @typedef {Object} MailMessage
 * @property {string} from        Dirección del remitente (la cuenta que envía).
 * @property {string} fromName    Nombre visible del remitente.
 * @property {string[]} to
 * @property {string} [replyTo]
 * @property {string} subject
 * @property {string} text        Cuerpo en texto plano.
 */

/**
 * Base64 de un texto UTF-8.
 * @param {string} value
 * @returns {string}
 */
export function base64Utf8(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

/**
 * Cabecera con caracteres no ASCII como "encoded-word" (RFC 2047).
 * @param {string} value
 * @returns {string}
 */
export function encodeHeader(value) {
  // eslint-disable-next-line no-control-regex
  if (/^[\x20-\x7e]*$/.test(value)) {
    return value;
  }
  return `=?UTF-8?B?${base64Utf8(value)}?=`;
}

/**
 * Parte un texto en líneas de como máximo `width` caracteres.
 * @param {string} value
 * @param {number} width
 * @returns {string}
 */
function wrap(value, width) {
  const lines = [];
  for (let index = 0; index < value.length; index += width) {
    lines.push(value.slice(index, index + width));
  }
  return lines.join("\r\n");
}

/**
 * ¿Dirección de correo segura para una cabecera? (sin saltos ni < > que permitan inyectar cabeceras)
 * @param {string} address
 * @returns {boolean}
 */
export function isSafeAddress(address) {
  return /^[^\s@<>,;"\\]+@[^\s@<>,;"\\]+\.[^\s@<>,;"\\]+$/.test(address);
}

/**
 * Fecha RFC 5322: "Sun, 29 Nov 2026 18:58:00 +0000".
 * @param {Date} date
 * @returns {string}
 */
export function rfc5322Date(date) {
  return date.toUTCString().replace("GMT", "+0000");
}

/**
 * Correo completo, con CRLF, listo para el comando DATA de SMTP.
 * @param {MailMessage} message
 * @param {Date} date
 * @param {string} messageId  "<id@dominio>"
 * @returns {string}
 */
export function buildMessage(message, date, messageId) {
  for (const address of [message.from, ...message.to, ...(message.replyTo === undefined ? [] : [message.replyTo])]) {
    if (!isSafeAddress(address)) {
      throw new Error(`Dirección de correo no válida: ${address}`);
    }
  }
  const headers = [
    `From: ${encodeHeader(message.fromName)} <${message.from}>`,
    `To: ${message.to.join(", ")}`,
    `Subject: ${encodeHeader(message.subject.replace(/[\r\n]+/g, " "))}`,
    `Date: ${rfc5322Date(date)}`,
    `Message-ID: ${messageId}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
  ];
  if (message.replyTo !== undefined) {
    headers.push(`Reply-To: ${message.replyTo}`);
  }
  const body = wrap(base64Utf8(message.text.replace(/\r?\n/g, "\r\n")), 76);
  return `${headers.join("\r\n")}\r\n\r\n${body}\r\n`;
}

/**
 * «Dot-stuffing» de SMTP: una línea que empieza con "." se envía con ".." para
 * que no se confunda con el final del mensaje. (Con base64 no ocurre en el
 * cuerpo, pero se aplica igual por seguridad.)
 * @param {string} data
 * @returns {string}
 */
export function dotStuff(data) {
  return data.replace(/(^|\r\n)\./g, "$1..");
}
