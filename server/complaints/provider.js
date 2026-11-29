// @ts-check

/**
 * @file Datos del proveedor para la hoja de reclamación.
 * Responsabilidad única: tomar de data/tienda.json la razón social, el RUC,
 * la dirección y el correo de reclamos, y completar lo que falte.
 */

import { STORE_NAME } from "../../js/domain/seo-text.js";

/** @typedef {import("../../js/domain/complaint.js").ProviderInfo} ProviderInfo */

/**
 * @param {Record<string, unknown>} settings  data/tienda.json
 * @param {string} origin
 * @returns {ProviderInfo & { email: string }}
 */
export function providerFrom(settings, origin) {
  const legal = typeof settings.legal === "object" && settings.legal !== null ? /** @type {Record<string, unknown>} */ (settings.legal) : {};
  /** @param {unknown} value */
  const text = (value) => (typeof value === "string" ? value.trim() : "");
  return {
    businessName: text(legal.businessName),
    tradeName: STORE_NAME,
    ruc: text(legal.ruc),
    address: text(legal.address),
    email: text(legal.email),
    url: `${origin}/`,
  };
}
