// @ts-check

/**
 * @file Diseño de la cotización en páginas A4.
 * Responsabilidad única: colocar la cotización (cabecera con logo y datos de
 * la empresa, cliente, tabla de productos, total en números y en letras,
 * condiciones y pie con número de página) sobre páginas PDF, partiendo las
 * descripciones largas y pasando a otra página cuando la tabla no cabe.
 * Pura: no toca el DOM; se prueba en Node.
 */

import { PdfPage, A4 } from "../lib/pdf/pdf-document.js";
import { textWidth, wrapText } from "../lib/pdf/font-metrics.js";

/** @typedef {import("../domain/quote.js").Quote} Quote */
/** @typedef {import("../lib/pdf/font-metrics.js").PdfFont} PdfFont */
/** @typedef {import("../lib/pdf/pdf-document.js").Rgb} Rgb */

/**
 * Logo ya registrado como imagen del documento.
 * @typedef {Object} LogoRef
 * @property {string} name    Nombre de la imagen en el PDF.
 * @property {number} aspect  Ancho / alto.
 */

/** Colores de la marca (verde Núa) y de apoyo. */
const COLORS = Object.freeze({
  brand: /** @type {Rgb} */ ([0.184, 0.435, 0.122]),
  text: /** @type {Rgb} */ ([0.11, 0.165, 0.102]),
  muted: /** @type {Rgb} */ ([0.39, 0.44, 0.39]),
  grid: /** @type {Rgb} */ ([0.74, 0.79, 0.73]),
  zebra: /** @type {Rgb} */ ([0.955, 0.972, 0.945]),
  white: /** @type {Rgb} */ ([1, 1, 1]),
});

const MARGIN = 40;
const RIGHT = A4.width - MARGIN;
const CONTENT_WIDTH = A4.width - 2 * MARGIN;
const FOOTER_TOP = A4.height - 46;

/** Columnas de la tabla: ancho en puntos (la descripción toma el resto). */
const COLUMN_WIDTHS = Object.freeze({ index: 26, qty: 46, unit: 72, total: 80 });
const DESCRIPTION_WIDTH = CONTENT_WIDTH - COLUMN_WIDTHS.index - COLUMN_WIDTHS.qty - COLUMN_WIDTHS.unit - COLUMN_WIDTHS.total;

const TABLE_FONT_SIZE = 9;
const TABLE_LINE = 11;
const CELL_PAD = 4;

/**
 * Agrupa miles con coma y deja dos decimales: 123456 céntimos → "1,234.56"
 * (el formato de los montos en Perú).
 * @param {number} cents
 * @returns {string}
 */
export function formatAmount(cents) {
  const negative = cents < 0;
  const absolute = Math.abs(Math.round(cents));
  const whole = String(Math.floor(absolute / 100));
  const decimals = String(absolute % 100).padStart(2, "0");
  let grouped = "";
  for (let index = 0; index < whole.length; index += 1) {
    const fromEnd = whole.length - index;
    grouped += whole[index];
    if (fromEnd > 1 && (fromEnd - 1) % 3 === 0) {
      grouped += ",";
    }
  }
  return `${negative ? "-" : ""}${grouped}.${decimals}`;
}

/**
 * Entero con separador de miles: 51800 → "51,800".
 * @param {number} value
 * @returns {string}
 */
export function formatInteger(value) {
  return formatAmount(value * 100).slice(0, -3);
}

/**
 * "AAAA-MM-DD" → "DD/MM/AAAA".
 * @param {string} isoDate
 * @returns {string}
 */
function formatDate(isoDate) {
  return `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}/${isoDate.slice(0, 4)}`;
}

/**
 * "51916669004" → "+51 916 669 004".
 * @param {string} digits
 * @returns {string}
 */
function formatWhatsApp(digits) {
  const local = digits.slice(-9);
  return `+${digits.slice(0, -9)} ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
}

/**
 * Texto alineado a la derecha en `right`.
 * @param {PdfPage} page
 * @param {string} text
 * @param {number} right
 * @param {number} y
 * @param {PdfFont} font
 * @param {number} size
 * @param {Rgb} [color]
 */
function textRight(page, text, right, y, font, size, color = COLORS.text) {
  page.text(text, right - textWidth(text, font, size), y, font, size, color);
}

/**
 * Línea para llenar a mano (cuando el cliente no escribió sus datos).
 * @param {PdfPage} page
 * @param {number} x
 * @param {number} y
 * @param {number} width
 */
function blankLine(page, x, y, width) {
  page.line(x, y + 2, x + width, y + 2, 0.5, COLORS.muted);
}

/**
 * Cabecera de la primera página: logo, título, número, fechas y empresa.
 * @param {PdfPage} page
 * @param {Quote} quote
 * @param {LogoRef | null} logo
 * @returns {number}  Y donde sigue el contenido.
 */
function drawHeader(page, quote, logo) {
  const { company } = quote;
  if (logo !== null) {
    const height = 52;
    page.image(logo.name, MARGIN, MARGIN - 6, Math.min(height * logo.aspect, 160), height);
  } else {
    page.text(company.tradeName, MARGIN, MARGIN + 26, "Helvetica-Bold", 26, COLORS.brand);
  }

  textRight(page, "COTIZACIÓN", RIGHT, MARGIN + 16, "Helvetica-Bold", 20, COLORS.brand);
  textRight(page, `N.° ${quote.number}`, RIGHT, MARGIN + 33, "Helvetica-Bold", 11);
  textRight(page, `Fecha de emisión: ${formatDate(quote.issuedOn)}`, RIGHT, MARGIN + 47, "Helvetica", 9);
  textRight(page, `Válida hasta: ${formatDate(quote.validUntil)}`, RIGHT, MARGIN + 59, "Helvetica-Bold", 9);

  let y = MARGIN + 66;
  const name = company.businessName === "" ? company.tradeName : company.businessName;
  page.text(name, MARGIN, y, "Helvetica-Bold", 11);
  y += 13;
  /** @type {string[]} */
  const details = [];
  if (company.businessName !== "" && company.businessName !== company.tradeName) {
    details.push(`Nombre comercial: ${company.tradeName}`);
  }
  if (company.ruc !== "") {
    details.push(`RUC: ${company.ruc}`);
  }
  if (company.address !== "") {
    details.push(company.address);
  }
  const contact = [`WhatsApp: ${formatWhatsApp(company.whatsapp)}`];
  if (company.email !== "") {
    contact.push(company.email);
  }
  details.push(contact.join("  ·  "));
  for (const detail of details) {
    page.text(detail, MARGIN, y, "Helvetica", 9, COLORS.muted);
    y += 11.5;
  }
  const site = company.website.replace(/^https?:\/\//, "");
  page.text(site, MARGIN, y, "Helvetica", 9, COLORS.brand);
  // En pruebas locales (http) no hay enlace: el PDF solo enlaza a direcciones https.
  if (company.website.startsWith("https://")) {
    page.link(MARGIN, y - 9, textWidth(site, "Helvetica", 9), 11, company.website);
  }
  page.link(MARGIN, y - 20.5, textWidth(contact[0], "Helvetica", 9), 11, `https://wa.me/${company.whatsapp}`);
  y += 12;

  page.line(MARGIN, y, RIGHT, y, 1, COLORS.brand);
  return y + 12;
}

/**
 * Recuadro con los datos del cliente (o líneas para llenarlos a mano).
 * @param {PdfPage} page
 * @param {Quote} quote
 * @param {number} top
 * @returns {number}
 */
function drawClient(page, quote, top) {
  const height = 40;
  page.rect(MARGIN, top, CONTENT_WIDTH, height, { fill: COLORS.zebra, stroke: COLORS.grid, lineWidth: 0.5 });
  const labelX = MARGIN + 10;
  const valueX = MARGIN + 92;
  const valueWidth = CONTENT_WIDTH - 102;

  page.text("Cliente:", labelX, top + 16, "Helvetica-Bold", 9);
  if (quote.client.name === "") {
    blankLine(page, valueX, top + 16, valueWidth);
  } else {
    page.text(wrapText(quote.client.name, "Helvetica", 9, valueWidth)[0], valueX, top + 16, "Helvetica", 9);
  }
  page.text("RUC / DNI:", labelX, top + 31, "Helvetica-Bold", 9);
  if (quote.client.document === "") {
    blankLine(page, valueX, top + 31, 160);
  } else {
    page.text(quote.client.document, valueX, top + 31, "Helvetica", 9);
  }
  return top + height + 14;
}

/**
 * Borde izquierdo de cada columna.
 * @returns {{ index: number, qty: number, description: number, unit: number, total: number, end: number }}
 */
function columnEdges() {
  const index = MARGIN;
  const qty = index + COLUMN_WIDTHS.index;
  const description = qty + COLUMN_WIDTHS.qty;
  const unit = description + DESCRIPTION_WIDTH;
  const total = unit + COLUMN_WIDTHS.unit;
  return { index, qty, description, unit, total, end: RIGHT };
}

/**
 * Encabezado de la tabla.
 * @param {PdfPage} page
 * @param {number} top
 * @returns {number}
 */
function drawTableHeader(page, top) {
  const edges = columnEdges();
  const height = 18;
  page.rect(MARGIN, top, CONTENT_WIDTH, height, { fill: COLORS.brand });
  const y = top + 12;
  const size = 8;
  page.text("N.°", edges.index + CELL_PAD, y, "Helvetica-Bold", size, COLORS.white);
  textRight(page, "CANT.", edges.description - CELL_PAD, y, "Helvetica-Bold", size, COLORS.white);
  page.text("DESCRIPCIÓN", edges.description + CELL_PAD, y, "Helvetica-Bold", size, COLORS.white);
  textRight(page, "P. UNIT. (S/)", edges.total - CELL_PAD, y, "Helvetica-Bold", size, COLORS.white);
  textRight(page, "IMPORTE (S/)", edges.end - CELL_PAD, y, "Helvetica-Bold", size, COLORS.white);
  return top + height;
}

/**
 * Alto de una fila según cuántas líneas ocupa su descripción.
 * @param {string[]} lines
 * @returns {number}
 */
function rowHeight(lines) {
  return lines.length * TABLE_LINE + 2 * CELL_PAD + 1;
}

/**
 * Una fila de la tabla.
 * @param {PdfPage} page
 * @param {number} top
 * @param {number} index  Posición (desde 1).
 * @param {import("../domain/quote.js").QuoteRow} row
 * @param {string[]} lines  Descripción ya partida.
 * @returns {number}
 */
function drawRow(page, top, index, row, lines) {
  const edges = columnEdges();
  const height = rowHeight(lines);
  if (index % 2 === 0) {
    page.rect(MARGIN, top, CONTENT_WIDTH, height, { fill: COLORS.zebra });
  }
  const baseline = top + CELL_PAD + TABLE_FONT_SIZE;
  page.text(String(index), edges.index + CELL_PAD, baseline, "Helvetica", TABLE_FONT_SIZE, COLORS.muted);
  textRight(page, formatInteger(row.qty), edges.description - CELL_PAD, baseline, "Helvetica", TABLE_FONT_SIZE);
  lines.forEach((line, lineIndex) => {
    page.text(line, edges.description + CELL_PAD, baseline + lineIndex * TABLE_LINE, "Helvetica", TABLE_FONT_SIZE);
  });
  textRight(page, formatAmount(row.unitCents), edges.total - CELL_PAD, baseline, "Helvetica", TABLE_FONT_SIZE);
  textRight(page, formatAmount(row.totalCents), edges.end - CELL_PAD, baseline, "Helvetica-Bold", TABLE_FONT_SIZE);
  page.line(MARGIN, top + height, RIGHT, top + height, 0.4, COLORS.grid);
  return top + height;
}

/**
 * Bordes verticales de un tramo de tabla (como en una hoja de cálculo).
 * @param {PdfPage} page
 * @param {number} top
 * @param {number} bottom
 */
function drawColumnRules(page, top, bottom) {
  const edges = columnEdges();
  for (const x of [edges.index, edges.qty, edges.description, edges.unit, edges.total, edges.end]) {
    page.line(x, top, x, bottom, 0.4, COLORS.grid);
  }
}

/**
 * Alto que ocupan el total, el monto en letras y las condiciones.
 * @param {Quote} quote
 * @returns {{ height: number, wordLines: string[], termLines: string[][] }}
 */
function measureClosing(quote) {
  const wordLines = wrapText(`SON: ${quote.totalInWords}`, "Helvetica", 8.5, CONTENT_WIDTH);
  const termLines = quote.terms.map((term) => wrapText(term, "Helvetica", 8.5, CONTENT_WIDTH - 10));
  const termsHeight = termLines.reduce((sum, lines) => sum + lines.length * 11, 0);
  return { height: 26 + 8 + wordLines.length * 11 + 18 + 12 + termsHeight, wordLines, termLines };
}

/**
 * Total, monto en letras y condiciones.
 * @param {PdfPage} page
 * @param {Quote} quote
 * @param {number} top
 * @param {ReturnType<typeof measureClosing>} closing
 */
function drawClosing(page, quote, top, closing) {
  const edges = columnEdges();
  const boxHeight = 24;
  page.rect(edges.unit, top, RIGHT - edges.unit, boxHeight, { fill: COLORS.brand });
  page.text("TOTAL S/", edges.unit + CELL_PAD + 2, top + 16, "Helvetica-Bold", 10, COLORS.white);
  textRight(page, formatAmount(quote.totalCents), RIGHT - CELL_PAD, top + 16, "Helvetica-Bold", 12, COLORS.white);
  const units = quote.units === 1 ? "1 unidad" : `${formatInteger(quote.units)} unidades`;
  const items = quote.rows.length === 1 ? "1 producto" : `${quote.rows.length} productos`;
  page.text(`${items} · ${units}`, MARGIN, top + 16, "Helvetica", 9, COLORS.muted);

  let y = top + boxHeight + 16;
  for (const line of closing.wordLines) {
    page.text(line, MARGIN, y, "Helvetica-Bold", 8.5);
    y += 11;
  }
  y += 12;
  page.text("Condiciones", MARGIN, y, "Helvetica-Bold", 9, COLORS.brand);
  y += 13;
  for (const lines of closing.termLines) {
    page.text("•", MARGIN, y, "Helvetica", 8.5, COLORS.muted);
    for (const line of lines) {
      page.text(line, MARGIN + 10, y, "Helvetica", 8.5, COLORS.muted);
      y += 11;
    }
  }
}

/**
 * Cabecera breve de las páginas siguientes.
 * @param {PdfPage} page
 * @param {Quote} quote
 * @returns {number}
 */
function drawContinuationHeader(page, quote) {
  page.text(`Cotización N.° ${quote.number} (continuación)`, MARGIN, MARGIN + 10, "Helvetica-Bold", 10, COLORS.brand);
  return MARGIN + 24;
}

/**
 * Pie de cada página.
 * @param {PdfPage} page
 * @param {Quote} quote
 * @param {number} pageNumber
 * @param {number} pageCount
 */
function drawFooter(page, quote, pageNumber, pageCount) {
  page.line(MARGIN, FOOTER_TOP, RIGHT, FOOTER_TOP, 0.5, COLORS.grid);
  const site = quote.company.website.replace(/^https?:\/\//, "");
  page.text(`Cotización N.° ${quote.number} · ${site}`, MARGIN, FOOTER_TOP + 14, "Helvetica", 7.5, COLORS.muted);
  textRight(page, `Página ${pageNumber} de ${pageCount}`, RIGHT, FOOTER_TOP + 14, "Helvetica", 7.5, COLORS.muted);
}

/**
 * Coloca toda la cotización.
 * @param {Quote} quote
 * @param {LogoRef | null} logo
 * @returns {PdfPage[]}
 */
export function layoutQuote(quote, logo) {
  /** @type {PdfPage[]} */
  const pages = [];
  const bottom = FOOTER_TOP - 10;

  let page = new PdfPage();
  pages.push(page);
  let y = drawClient(page, quote, drawHeader(page, quote, logo));
  let tableTop = y;
  y = drawTableHeader(page, y);

  quote.rows.forEach((row, index) => {
    const lines = wrapText(row.description, "Helvetica", TABLE_FONT_SIZE, DESCRIPTION_WIDTH - 2 * CELL_PAD);
    if (y + rowHeight(lines) > bottom) {
      drawColumnRules(page, tableTop, y);
      page = new PdfPage();
      pages.push(page);
      tableTop = drawContinuationHeader(page, quote);
      y = drawTableHeader(page, tableTop);
    }
    y = drawRow(page, y, index + 1, row, lines);
  });
  drawColumnRules(page, tableTop, y);

  const closing = measureClosing(quote);
  if (y + 10 + closing.height > bottom) {
    page = new PdfPage();
    pages.push(page);
    y = drawContinuationHeader(page, quote);
  }
  drawClosing(page, quote, y + 10, closing);

  pages.forEach((item, index) => drawFooter(item, quote, index + 1, pages.length));
  return pages;
}
