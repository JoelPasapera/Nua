// @ts-check

/**
 * @file Pruebas de la cotización en PDF: montos en letras, métricas y corte de
 * texto, datos de la cotización (validez recortada por ofertas), diseño en
 * varias páginas y validez del PDF (qpdf y pypdf).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { skipWithout } from "./helpers/tools.js";

import { amountInWords, integerToWords } from "../js/domain/number-words.js";
import { textWidth, toWinAnsi, wrapText } from "../js/lib/pdf/font-metrics.js";
import { buildQuote } from "../js/domain/quote.js";
import { formatAmount, formatInteger, layoutQuote } from "../js/quote/quote-layout.js";
import { PdfPage, createVectorPdf } from "../js/lib/pdf/pdf-document.js";

test("montos en letras", () => {
  assert.equal(integerToWords(0), "CERO");
  assert.equal(integerToWords(1), "UNO");
  assert.equal(integerToWords(16), "DIECISÉIS");
  assert.equal(integerToWords(21), "VEINTIUNO");
  assert.equal(integerToWords(100), "CIEN");
  assert.equal(integerToWords(101), "CIENTO UNO");
  assert.equal(integerToWords(1000), "MIL");
  assert.equal(integerToWords(21000), "VEINTIÚN MIL");
  assert.equal(integerToWords(31_000), "TREINTA Y UN MIL");
  assert.equal(integerToWords(1_000_000), "UN MILLÓN");
  assert.equal(integerToWords(2_501_100), "DOS MILLONES QUINIENTOS UN MIL CIEN");
  assert.equal(amountInWords(18250), "CIENTO OCHENTA Y DOS CON 50/100 SOLES");
  assert.equal(amountInWords(100), "UNO CON 00/100 SOL");
  assert.equal(amountInWords(25079584), "DOSCIENTOS CINCUENTA MIL SETECIENTOS NOVENTA Y CINCO CON 84/100 SOLES");
  assert.throws(() => integerToWords(1_000_000_000), RangeError);
});

test("métricas de Helvetica, WinAnsi y corte de líneas", () => {
  assert.equal(textWidth("A", "Helvetica", 1000), 667);
  assert.equal(textWidth("A", "Helvetica-Bold", 1000), 722);
  assert.deepEqual(toWinAnsi("Ñandú ¿×° €—🙂"), [0xd1, 0x61, 0x6e, 0x64, 0xfa, 0x20, 0xbf, 0xd7, 0xb0, 0x20, 0x80, 0x97, 0x3f]);
  const lines = wrapText("Jabón artesanal en barra con un nombre bastante largo", "Helvetica", 9, 100);
  assert.ok(lines.length > 1);
  for (const line of lines) {
    assert.ok(textWidth(line, "Helvetica", 9) <= 100);
  }
  assert.ok(wrapText("Supercalifragilisticoespialidoso", "Helvetica", 9, 40).every((line) => textWidth(line, "Helvetica", 9) <= 40));
});

test("formato de montos de Perú", () => {
  assert.equal(formatAmount(25079584), "250,795.84");
  assert.equal(formatAmount(1290), "12.90");
  assert.equal(formatAmount(5), "0.05");
  assert.equal(formatInteger(51800), "51,800");
});

/**
 * Línea de «Mi lista» de prueba.
 * @param {string} name
 * @param {number} price
 * @param {number} qty
 * @param {Record<string, unknown>} [extra]
 * @returns {any}
 */
function line(name, price, qty, extra = {}) {
  return { qty, unitPrice: price, lineTotal: price * qty, variant: { label: "Coco" }, product: { name, price, variantName: "Aroma", variants: [{}], ...extra } };
}

const SETTINGS = /** @type {any} */ ({
  whatsapp: "51916669004",
  legal: { businessName: "Joel Pasapera", ruc: "10123456789", address: "Lima", email: "a@b.pe" },
  quote: { validityDays: 7, terms: "Precios incluyen IGV.\n\n Entrega en Lima. " },
});
const CONTEXT = { reference: "NUA-7K2Q9M", website: "https://nua-oficial.pages.dev", now: new Date("2026-11-30T16:00:00Z") };

test("datos de la cotización: total, letras, condiciones y validez", () => {
  const quote = buildQuote([line("Toallas Vesper x 10", 300, 51800), line("Peine", 590, 2)], SETTINGS, { name: " Bodega Rosa ", document: "" }, CONTEXT);
  assert.equal(quote.totalCents, 15541180);
  assert.equal(quote.units, 51802);
  assert.equal(quote.issuedOn, "2026-11-30");
  assert.equal(quote.validUntil, "2026-12-07");
  assert.equal(quote.client.name, "Bodega Rosa");
  assert.deepEqual(quote.terms, ["Precios en soles (S/).", "Precios incluyen IGV.", "Entrega en Lima."]);
  assert.match(quote.totalInWords, /^CIENTO CINCUENTA Y CINCO MIL CUATROCIENTOS ONCE CON 80\/100 SOLES$/);

  // Una oferta que vence antes recorta la validez.
  const sale = buildQuote([line("Crema", 3290, 2, { compareAt: 3790, saleEndsAt: "2026-12-03" })], SETTINGS, { name: "", document: "" }, CONTEXT);
  assert.equal(sale.validUntil, "2026-12-03");
  assert.equal(sale.validityCappedBySale, true);
  assert.equal(sale.terms.length, 4);
});

/**
 * Valida un PDF con qpdf y lee su texto con pypdf.
 * @param {Uint8Array} bytes
 * @returns {{ pages: number, text: string }}
 */
function inspectPdf(bytes) {
  const path = join(mkdtempSync(join(tmpdir(), "cot-")), "c.pdf");
  writeFileSync(path, bytes);
  execFileSync("qpdf", ["--check", path], { stdio: "pipe" });
  const script = "import sys,json,pypdf; r=pypdf.PdfReader(sys.argv[1]); print(json.dumps({'pages':len(r.pages),'text':''.join(p.extract_text() for p in r.pages)}))";
  return JSON.parse(execFileSync("python3", ["-c", script, path], { encoding: "utf8" }));
}

test("el PDF es válido, trae los datos y pasa a otra página si hay muchos productos", { skip: skipWithout("qpdf", "python", "pypdf") }, () => {
  const lines = [line("Crema corporal hidratante 500 ml", 3290, 2)];
  for (let index = 0; index < 45; index += 1) {
    lines.push(line(`Jabón artesanal número ${index}`, 1290, 3));
  }
  const quote = buildQuote(lines, SETTINGS, { name: "Distribuidora Ñandú S.A.C.", document: "20123456789" }, CONTEXT);
  const pages = layoutQuote(quote, { name: "Logo", aspect: 2.5 });
  assert.ok(pages.length >= 2);
  // Imagen JPEG mínima válida para el logo (1×1).
  const jpeg = Uint8Array.from(Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==", "base64"));
  const pdf = createVectorPdf(pages, new Map([["Logo", { jpeg, pixelWidth: 1, pixelHeight: 1 }]]), { title: "Cotización NUA-7K2Q9M", author: "Joel Pasapera" });
  const { pages: count, text } = inspectPdf(pdf);
  assert.equal(count, pages.length);
  assert.match(text, /COTIZACIÓN/);
  assert.match(text, /NUA-7K2Q9M/);
  assert.match(text, /Distribuidora Ñandú S\.A\.C\./);
  assert.match(text, /RUC: 10123456789/);
  assert.match(text, /Página 1 de \d/);
  assert.match(text, /SON: /);
  assert.ok(pdf.byteLength < 60_000, "una cotización vectorial pesa pocos KB");
});

test("en pruebas locales (http) la cotización se genera sin enlace a la web", () => {
  const quote = buildQuote([line("Peine", 590, 1)], SETTINGS, { name: "", document: "" }, { ...CONTEXT, website: "http://127.0.0.1:8788" });
  const [page] = layoutQuote(quote, null);
  assert.equal(page.links.some((link) => link.url.startsWith("http:")), false);
});

test("el escritor de PDF rechaza enlaces e imágenes no válidos", () => {
  const page = new PdfPage();
  assert.throws(() => page.link(0, 0, 10, 10, "javascript:alert(1)"));
  assert.throws(() => page.image("../x", 0, 0, 1, 1));
  page.image("Falta", 0, 0, 1, 1);
  assert.throws(() => createVectorPdf([page], new Map(), { title: "x", author: "y" }), /Falta la imagen/);
});
