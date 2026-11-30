// @ts-check

/**
 * @file Cotización en PDF a partir de «Mi lista».
 * Responsabilidad única: juntar los datos (domain/quote.js), el diseño
 * (quote-layout.js), el logo y el escritor de PDF, y devolver el archivo.
 */

import { buildQuote } from "../domain/quote.js";
import { layoutQuote } from "./quote-layout.js";
import { createVectorPdf } from "../lib/pdf/pdf-document.js";
import { logoForPdf } from "./logo-raster.js";

/** @typedef {import("../types.js").ResolvedCartLine} ResolvedCartLine */
/** @typedef {import("../data/store-settings.js").StoreSettings} StoreSettings */
/** @typedef {import("../domain/quote.js").QuoteClient} QuoteClient */

/**
 * @param {readonly ResolvedCartLine[]} lines
 * @param {StoreSettings} settings
 * @param {QuoteClient} client
 * @param {string} reference  Código de la lista (NUA-…).
 * @returns {Promise<File>}
 */
export async function createQuotePdf(lines, settings, client, reference) {
  const quote = buildQuote(lines, settings, client, { reference, website: location.origin, now: new Date() });
  const logo = await logoForPdf();
  /** @type {Map<string, import("../lib/pdf/pdf-document.js").PdfImage>} */
  const images = new Map();
  if (logo !== null) {
    images.set("Logo", logo);
  }
  const pages = layoutQuote(quote, logo === null ? null : { name: "Logo", aspect: logo.pixelWidth / logo.pixelHeight });
  const bytes = createVectorPdf(pages, images, { title: `Cotización ${quote.number}`, author: quote.company.businessName || quote.company.tradeName });
  return new File([bytes], `cotizacion-${quote.number}.pdf`, { type: "application/pdf" });
}
