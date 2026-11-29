// @ts-check

/**
 * @file Enlaces de WhatsApp.
 * Responsabilidad única: armar el enlace que abre un chat de WhatsApp con un
 * número y un mensaje ya escritos. Función pura, sin DOM.
 *
 * wa.me abre la app en el celular y WhatsApp Web en la computadora; el cliente
 * solo pulsa «Enviar». No hace falta ninguna API ni cuenta de empresa.
 */

/**
 * @param {string} number  Con código de país y solo dígitos ("51916669004").
 * @param {string} text    Mensaje que aparecerá escrito en el chat.
 * @returns {string}
 */
export function buildWhatsAppUrl(number, text) {
  const digits = number.replace(/\D+/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
