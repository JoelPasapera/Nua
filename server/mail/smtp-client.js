// @ts-check

/**
 * @file Cliente SMTP mínimo, escrito desde cero.
 * Responsabilidad única: conversar con un servidor SMTP sobre un flujo de
 * bytes ya abierto (EHLO, AUTH LOGIN, MAIL FROM, RCPT TO, DATA, QUIT) y
 * entregar un mensaje. No abre conexiones: recibe el flujo, así se prueba en
 * Node con un servidor falso y en Cloudflare usa un socket TLS (smtp-socket.js).
 */

import { base64Utf8, dotStuff } from "./mime.js";

/**
 * Flujo bidireccional de bytes (lo que devuelve connect() de Cloudflare).
 * @typedef {Object} ByteStream
 * @property {ReadableStream<Uint8Array>} readable
 * @property {WritableStream<Uint8Array>} writable
 */

/**
 * @typedef {Object} SmtpCredentials
 * @property {string} user
 * @property {string} pass
 */

/**
 * @typedef {Object} SmtpReply
 * @property {number} code
 * @property {string[]} lines
 */

/** Error con el código y el texto que respondió el servidor. */
export class SmtpError extends Error {
  /**
   * @param {string} step
   * @param {SmtpReply} reply
   */
  constructor(step, reply) {
    super(`SMTP ${step}: ${reply.code} ${reply.lines.join(" ")}`);
    this.name = "SmtpError";
    this.code = reply.code;
  }
}

/**
 * Lector de respuestas SMTP: acumula bytes y entrega respuestas completas
 * (una respuesta multilínea termina en la línea "NNN texto", con espacio).
 */
class ReplyReader {
  /** @param {ReadableStream<Uint8Array>} readable */
  constructor(readable) {
    this.reader = readable.getReader();
    this.decoder = new TextDecoder();
    this.buffer = "";
  }

  /**
   * @returns {Promise<SmtpReply>}
   */
  async next() {
    /** @type {string[]} */
    const lines = [];
    for (;;) {
      const newline = this.buffer.indexOf("\r\n");
      if (newline === -1) {
        const { value, done } = await this.reader.read();
        if (done) {
          throw new Error("El servidor SMTP cerró la conexión.");
        }
        this.buffer += this.decoder.decode(value, { stream: true });
        continue;
      }
      const line = this.buffer.slice(0, newline);
      this.buffer = this.buffer.slice(newline + 2);
      const match = /^(\d{3})([ -])(.*)$/.exec(line);
      if (match === null) {
        throw new Error(`Respuesta SMTP inesperada: ${line}`);
      }
      lines.push(match[3]);
      if (match[2] === " ") {
        return { code: Number(match[1]), lines };
      }
    }
  }

  release() {
    this.reader.releaseLock();
  }
}

/**
 * Envía un mensaje por una conexión SMTP ya abierta.
 * @param {ByteStream} stream
 * @param {SmtpCredentials | null} credentials  null si el servidor no pide autenticación.
 * @param {string} from
 * @param {string[]} recipients
 * @param {string} data  Mensaje completo (mime.js → buildMessage).
 * @param {string} [heloName]
 * @returns {Promise<void>}
 */
export async function sendOverStream(stream, credentials, from, recipients, data, heloName = "nua-oficial.pages.dev") {
  const reader = new ReplyReader(stream.readable);
  const writer = stream.writable.getWriter();
  const encoder = new TextEncoder();

  /**
   * Envía una línea y comprueba el código de la respuesta.
   * @param {string | null} command  null = solo leer (saludo inicial).
   * @param {number[]} expected
   * @param {string} step
   * @returns {Promise<SmtpReply>}
   */
  async function exchange(command, expected, step) {
    if (command !== null) {
      await writer.write(encoder.encode(`${command}\r\n`));
    }
    const reply = await reader.next();
    if (!expected.includes(reply.code)) {
      throw new SmtpError(step, reply);
    }
    return reply;
  }

  try {
    await exchange(null, [220], "saludo");
    await exchange(`EHLO ${heloName}`, [250], "EHLO");
    if (credentials !== null) {
      await exchange("AUTH LOGIN", [334], "AUTH");
      await exchange(base64Utf8(credentials.user), [334], "usuario");
      await exchange(base64Utf8(credentials.pass), [235], "contraseña");
    }
    await exchange(`MAIL FROM:<${from}>`, [250], "MAIL FROM");
    for (const recipient of recipients) {
      await exchange(`RCPT TO:<${recipient}>`, [250, 251], "RCPT TO");
    }
    await exchange("DATA", [354], "DATA");
    await writer.write(encoder.encode(`${dotStuff(data)}\r\n.\r\n`));
    await exchange(null, [250], "envío");
    await exchange("QUIT", [221], "QUIT").catch(() => undefined);
  } finally {
    reader.release();
    await writer.close().catch(() => undefined);
  }
}
