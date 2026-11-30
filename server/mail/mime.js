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
 * Bytes de texto por "encoded-word" (RFC 2047).
 *
 * La norma pone dos límites: cada palabra codificada mide como mucho 75
 * caracteres, y la línea que la contiene, 76. La primera palabra comparte
 * línea con el nombre de la cabecera ("Subject: " son 9 caracteres), así que
 * le quedan 67: 12 son de "=?UTF-8?B?" y "?=", y los 55 restantes dan para 52
 * caracteres de base64 (grupos completos de 4), es decir 39 bytes.
 */
const ENCODED_WORD_BYTES = 39;

/**
 * Cabecera con caracteres no ASCII como "encoded-words" (RFC 2047).
 *
 * Un texto largo se reparte en varias, separadas por un salto de línea
 * plegado, cortando siempre entre caracteres completos (una «ñ» son dos bytes
 * y no puede quedar partida entre dos palabras codificadas). Los programas de
 * correo las vuelven a unir sin espacios.
 * @param {string} value
 * @returns {string}
 */
export function encodeHeader(value) {
  // eslint-disable-next-line no-control-regex
  if (/^[\x20-\x7e]*$/.test(value)) {
    return value;
  }
  const encoder = new TextEncoder();
  /** @type {string[]} */
  const chunks = [];
  let chunk = "";
  let chunkBytes = 0;
  // for…of recorre caracteres completos (también los que ocupan dos unidades UTF-16).
  for (const char of value) {
    const size = encoder.encode(char).length;
    if (chunkBytes + size > ENCODED_WORD_BYTES) {
      chunks.push(chunk);
      chunk = "";
      chunkBytes = 0;
    }
    chunk += char;
    chunkBytes += size;
  }
  if (chunk !== "") {
    chunks.push(chunk);
  }
  return chunks.map((part) => `=?UTF-8?B?${base64Utf8(part)}?=`).join("\r\n ");
}

/** Largo máximo de una línea de cabecera que lleva palabras codificadas (RFC 2047). */
const MAX_HEADER_LINE = 76;

/**
 * Nombre visible de un remitente, listo para una cabecera de dirección.
 *
 * Con tildes o eñes va como palabras codificadas. Si es solo ASCII va entre
 * comillas: una coma o un punto sin comillas ("Nua, S.A.C.") harían que el
 * programa de correo leyera varias direcciones en lugar de una.
 * @param {string} name
 * @returns {string}
 */
function displayName(name) {
  const oneLine = name.replace(/[\r\n]+/g, " ");
  // eslint-disable-next-line no-control-regex
  if (/^[\x20-\x7e]*$/.test(oneLine)) {
    return `"${oneLine.replace(/["\\]/g, "\\$&")}"`;
  }
  return encodeHeader(oneLine);
}

/**
 * Cabecera de dirección: "From: Nombre <correo>". Si la dirección no cabe en la
 * misma línea que el nombre, pasa a la siguiente (plegado estándar de cabeceras).
 * @param {string} header   "From"
 * @param {string} name     Nombre visible.
 * @param {string} address  Dirección ya validada con isSafeAddress().
 * @returns {string}
 */
export function mailboxHeader(header, name, address) {
  const start = `${header}: ${displayName(name)}`;
  const lastLineLength = start.length - (start.lastIndexOf("\n") + 1);
  const mailbox = `<${address}>`;
  const fitsOnSameLine = lastLineLength + 1 + mailbox.length <= MAX_HEADER_LINE;
  return `${start}${fitsOnSameLine ? " " : "\r\n "}${mailbox}`;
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
    mailboxHeader("From", message.fromName, message.from),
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
