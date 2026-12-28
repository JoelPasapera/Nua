// @ts-check

/**
 * @file Cotización a partir de «Mi lista».
 * Responsabilidad única: reunir los datos de una cotización (empresa, cliente,
 * productos, total, validez y condiciones) sin dibujar nada. La validez no pasa
 * del último día de las ofertas incluidas: así no se cotiza un precio de oferta
 * que vencerá antes.
 */

import { addDays, limaDate } from "./business-days.js";
import { amountInWords } from "./number-words.js";
import { lineLabel } from "./order-list.js";

/** @typedef {import("../types.js").ResolvedCartLine} ResolvedCartLine */
/** @typedef {import("../data/store-settings.js").StoreSettings} StoreSettings */

/**
 * @typedef {Object} QuoteCompany
 * @property {string} tradeName     "Núa"
 * @property {string} businessName  Razón social (puede ir vacía).
 * @property {string} ruc
 * @property {string} address
 * @property {string} whatsapp      "51916669004"
 * @property {string} email
 * @property {string} website       "https://nua-oficial.pages.dev"
 */

/**
 * @typedef {Object} QuoteClient
 * @property {string} name      Nombre o razón social (vacío = línea para llenar a mano).
 * @property {string} document  RUC o DNI.
 */

/**
 * @typedef {Object} QuoteRow
 * @property {number} qty
 * @property {string} description
 * @property {number} unitCents
 * @property {number} totalCents
 */

/**
 * @typedef {Object} Quote
 * @property {string} number       Código del pedido de la lista (NUA-…).
 * @property {string} issuedOn     Fecha de Lima "AAAA-MM-DD".
 * @property {string} validUntil   Fecha de Lima "AAAA-MM-DD".
 * @property {boolean} validityCappedBySale  La validez la recorta el fin de una oferta.
 * @property {QuoteCompany} company
 * @property {QuoteClient} client
 * @property {QuoteRow[]} rows
 * @property {number} units
 * @property {number} totalCents
 * @property {string} totalInWords
 * @property {string[]} terms
 */

/** Validez por defecto, en días. */
export const DEFAULT_VALIDITY_DAYS = 7;

/**
 * @param {readonly ResolvedCartLine[]} lines
 * @param {StoreSettings} settings
 * @param {QuoteClient} client
 * @param {{ reference: string, website: string, now: Date }} context
 * @returns {Quote}
 */
export function buildQuote(lines, settings, client, context) {
  const issuedOn = limaDate(context.now);
  let validUntil = addDays(issuedOn, settings.quote.validityDays);
  let validityCappedBySale = false;

  const rows = lines.map((line) => {
    const { product } = line;
    // Una variante con precio propio no está en la oferta del producto: su precio no vence con ella.
    const usesSalePrice = product.compareAt !== undefined && line.variant.price === undefined;
    if (usesSalePrice && product.saleEndsAt !== undefined && product.saleEndsAt < validUntil) {
      validUntil = product.saleEndsAt;
      validityCappedBySale = true;
    }
    return {
      qty: line.qty,
      description: lineLabel(line),
      unitCents: line.unitPrice,
      totalCents: line.lineTotal,
    };
  });
  const totalCents = rows.reduce((sum, row) => sum + row.totalCents, 0);

  /** @type {string[]} */
  const terms = ["Precios en soles (S/)."];
  if (validityCappedBySale) {
    terms.push("Incluye precios de oferta: la validez de la cotización llega hasta el fin de la oferta.");
  }
  for (const line of settings.quote.terms.split(/\r?\n/)) {
    if (line.trim() !== "") {
      terms.push(line.trim());
    }
  }

  return {
    number: context.reference,
    issuedOn,
    validUntil,
    validityCappedBySale,
    company: {
      tradeName: "Núa",
      businessName: settings.legal.businessName,
      ruc: settings.legal.ruc,
      address: settings.legal.address,
      whatsapp: settings.whatsapp,
      email: settings.legal.email,
      website: context.website,
    },
    client: { name: client.name.trim(), document: client.document.trim() },
    rows,
    units: rows.reduce((sum, row) => sum + row.qty, 0),
    totalCents,
    totalInWords: amountInWords(totalCents),
    terms,
  };
}
