// @ts-check

/**
 * @file Punto de entrada de la página «Política de privacidad».
 * Responsabilidad única: poner en el texto los datos del negocio (los de
 * data/tienda.json, que se editan en el panel) y quitar lo que no aplica a
 * esta tienda: el pago en línea, si no está activado.
 *
 * El texto legal está en privacidad.html y se lee entero sin JavaScript; este
 * módulo solo lo completa.
 */

import { el } from "../lib/dom.js";
import { formatPhone, loadStoreSettings } from "../data/store-settings.js";

/** @typedef {import("../data/store-settings.js").StoreSettings} StoreSettings */

/** Prefijo del Perú en un número de WhatsApp. */
const COUNTRY_PREFIX = "51";

/**
 * Número de WhatsApp como se lee: "51916669004" → "+51 916 669 004".
 * @param {string} digits
 * @returns {string}
 */
function readablePhone(digits) {
  if (digits.startsWith(COUNTRY_PREFIX) && digits.length === 11) {
    return `+${COUNTRY_PREFIX} ${formatPhone(digits.slice(COUNTRY_PREFIX.length))}`;
  }
  return `+${digits}`;
}

/**
 * Rellena el recuadro con los datos del responsable.
 * @param {StoreSettings} settings
 * @returns {void}
 */
function showController(settings) {
  const list = document.querySelector("[data-controller]");
  if (list === null) {
    return;
  }
  /** @type {[string, string][]} */
  const rows = [
    ["Razón social", settings.legal.businessName],
    ["Nombre comercial", "Núa"],
    ["RUC", settings.legal.ruc],
    ["Dirección", settings.legal.address],
    ["Correo", settings.legal.email],
    ["WhatsApp", settings.whatsapp === "" ? "" : readablePhone(settings.whatsapp)],
  ];
  list.replaceChildren(...rows
    .filter(([, value]) => value !== "")
    .map(([label, value]) => el("div", {}, [el("dt", { text: label }), el("dd", { text: value })])));
}

/**
 * Pone los medios de contacto donde el texto dice «escríbenos».
 * @param {StoreSettings} settings
 * @returns {void}
 */
function showContact(settings) {
  const email = settings.legal.email;
  const whatsapp = settings.whatsapp;
  if (email === "" && whatsapp === "") {
    return;
  }
  for (const slot of document.querySelectorAll("[data-contact]")) {
    /** @type {Array<HTMLElement | string>} */
    const parts = [];
    if (email !== "") {
      parts.push("a ", el("a", { text: email, attrs: { href: `mailto:${email}` } }));
    }
    if (whatsapp !== "") {
      parts.push(email === "" ? "por WhatsApp al " : " o por WhatsApp al ", el("a", { text: readablePhone(whatsapp), attrs: { href: `https://wa.me/${whatsapp}`, rel: "noopener" } }));
    }
    slot.replaceChildren(...parts);
  }
}

/**
 * Quita las frases sobre el pago en línea si la tienda no lo ofrece.
 * @param {StoreSettings} settings
 * @returns {void}
 */
function hideUnusedServices(settings) {
  if (settings.pagos.mercadoPago) {
    return;
  }
  for (const item of document.querySelectorAll("[data-online-payment]")) {
    item.remove();
  }
}

/**
 * @returns {Promise<void>}
 */
async function main() {
  const settings = await loadStoreSettings("data/tienda.json");
  showController(settings);
  showContact(settings);
  hideUnusedServices(settings);
}

void main();
