// @ts-check

/**
 * @file Envío de correo desde una función de Cloudflare.
 * Responsabilidad única: leer la configuración SMTP de las variables de
 * entorno, abrir el socket (TLS directo en el puerto 465, como Gmail) con la
 * API de sockets de Cloudflare y entregar el mensaje con smtp-client.js.
 *
 * Variables (Cloudflare Pages → Settings → Variables and Secrets):
 *   SMTP_USER   cuenta que envía, p. ej. tu Gmail.
 *   SMTP_PASS   contraseña de aplicación de esa cuenta (no la contraseña normal).
 *   SMTP_HOST   opcional, por defecto smtp.gmail.com.
 *   SMTP_PORT   opcional, por defecto 465.
 *   SMTP_SECURE opcional: "tls" (por defecto) u "off" (solo para pruebas locales).
 */

import { buildMessage } from "./mime.js";
import { sendOverStream } from "./smtp-client.js";

/** @typedef {import("./mime.js").MailMessage} MailMessage */

/**
 * @typedef {Object} MailEnv
 * @property {string} [SMTP_USER]
 * @property {string} [SMTP_PASS]
 * @property {string} [SMTP_HOST]
 * @property {string} [SMTP_PORT]
 * @property {string} [SMTP_SECURE]
 */

/**
 * ¿Está configurado el envío de correos?
 * @param {MailEnv} env
 * @returns {boolean}
 */
export function mailConfigured(env) {
  return typeof env.SMTP_USER === "string" && env.SMTP_USER !== "" && typeof env.SMTP_PASS === "string" && env.SMTP_PASS !== "";
}

/**
 * Cuenta que envía (también es el remitente).
 * @param {MailEnv} env
 * @returns {string}
 */
export function senderAddress(env) {
  return env.SMTP_USER ?? "";
}

/**
 * Envía un correo. Lanza un error si no se pudo.
 * @param {MailEnv} env
 * @param {Omit<MailMessage, "from">} message
 * @returns {Promise<void>}
 */
export async function sendMail(env, message) {
  if (!mailConfigured(env)) {
    throw new Error("El envío de correos no está configurado.");
  }
  const user = /** @type {string} */ (env.SMTP_USER);
  const host = env.SMTP_HOST ?? "smtp.gmail.com";
  const port = Number(env.SMTP_PORT ?? "465");
  const secure = env.SMTP_SECURE !== "off";
  const domain = user.split("@")[1] ?? "localhost";
  const data = buildMessage({ ...message, from: user }, new Date(), `<${crypto.randomUUID()}@${domain}>`);

  const { connect } = await import("cloudflare:sockets");
  const socket = connect({ hostname: host, port }, { secureTransport: secure ? "on" : "off", allowHalfOpen: false });
  try {
    await sendOverStream(socket, { user, pass: /** @type {string} */ (env.SMTP_PASS) }, user, message.to, data);
  } finally {
    await socket.close().catch(() => undefined);
  }
}
