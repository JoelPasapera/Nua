// @ts-check

/**
 * @file Pruebas del catálogo exportable: escritor de PDF y distribución en páginas.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { A4, createPdf, pdfLiteral, pdfTextString } from "../js/admin/catalog-export/pdf-writer.js";
import { PDF_A4, SOCIAL_4X5, paginate } from "../js/admin/catalog-export/catalog-layout.js";

const JPEG = new Uint8Array(readFileSync("/tmp/tiny.jpg"));

test("pdfTextString y pdfLiteral codifican bien", () => {
  assert.equal(pdfTextString("Ñú"), "<FEFF00D100FA>");
  assert.equal(pdfLiteral("https://x.pe/a(b)"), "(https://x.pe/a\\(b\\))");
  assert.throws(() => pdfLiteral("https://x.pe/jabón"), /ASCII/);
});

test("createPdf genera un PDF válido con páginas, imagen y enlaces", () => {
  const bytes = createPdf([
    { jpeg: JPEG, pixelWidth: 124, pixelHeight: 175, links: [{ x: 10, y: 20, width: 50, height: 40, url: "https://nua.pages.dev/p/jabon" }] },
    { jpeg: JPEG, pixelWidth: 124, pixelHeight: 175, links: [] },
  ], { pageWidthPt: A4.widthPt, pageHeightPt: A4.heightPt, title: "Catálogo Núa" });

  const dir = mkdtempSync(join(tmpdir(), "pdf-"));
  const file = join(dir, "c.pdf");
  writeFileSync(file, bytes);

  // qpdf revisa la estructura completa (xref, objetos, flujos).
  const check = execFileSync("qpdf", ["--check", file]).toString();
  assert.match(check, /No syntax or stream encoding errors found/);

  // pypdf, un lector independiente: páginas, tamaño, enlace y título.
  const script = [
    "import sys, json, pypdf",
    "r = pypdf.PdfReader(sys.argv[1])",
    "p = r.pages[0]",
    "a = p['/Annots'][0].get_object()",
    "print(json.dumps({'pages': len(r.pages), 'box': [float(v) for v in p.mediabox], 'uri': a['/A']['/URI'], 'rect': [round(float(v), 2) for v in a['/Rect']], 'title': r.metadata.title}))",
  ].join("\n");
  const info = JSON.parse(execFileSync("python3", ["-c", script, file]).toString());
  assert.equal(info.pages, 2);
  assert.deepEqual(info.box, [0, 0, 595.28, 841.89]);
  assert.equal(info.uri, "https://nua.pages.dev/p/jabon");
  assert.equal(info.title, "Catálogo Núa");
  // Rect en puntos con el origen abajo: x = 10 px · (595.28 / 124), y desde abajo.
  const sx = 595.28 / 124;
  const sy = 841.89 / 175;
  assert.deepEqual(info.rect, [10 * sx, 841.89 - 60 * sy, 60 * sx, 841.89 - 20 * sy].map((v) => Math.round(v * 100) / 100));
});

test("paginate no deja títulos huérfanos y repite el título al continuar", () => {
  const items = (n) => Array.from({ length: n }, (_, i) => i);
  const pages = paginate([
    { title: "Jabones", items: items(10) },
    { title: "Vacío", items: [] },
    { title: "Toallas", items: items(2) },
  ], PDF_A4);

  for (const page of pages) {
    const last = page.placements[page.placements.length - 1];
    assert.notEqual(last.kind, "section", "una página no puede terminar en un título");
    for (const placement of page.placements) {
      assert.ok(placement.y + placement.height <= PDF_A4.height - PDF_A4.footer, "nada invade el pie");
      assert.ok(placement.y >= PDF_A4.header, "nada invade la cabecera");
    }
  }
  const titles = pages.flatMap((page) => page.placements.filter((p) => p.kind === "section").map((p) => (p.kind === "section" ? `${p.title}${p.continued ? "+" : ""}` : "")));
  assert.deepEqual(titles, ["Jabones", "Jabones+", "Toallas"].filter((t) => titles.includes(t)));
  assert.equal(titles.includes("Vacío"), false);
  const itemCount = pages.flatMap((page) => page.placements).filter((p) => p.kind === "item").length;
  assert.equal(itemCount, 12);
});

test("los dos formatos caben: tres filas por página aun con título", () => {
  for (const spec of [PDF_A4, SOCIAL_4X5]) {
    const pages = paginate([{ title: "A", items: Array.from({ length: spec.columns * 3 }, (_, i) => i) }], spec);
    assert.equal(pages.length, 1, `${spec.id}: ${spec.columns * 3} productos con su título deben caber en una página`);
  }
});

test("pluralVariantName pluraliza en español", async () => {
  const { pluralVariantName } = await import("../js/admin/catalog-export/catalog-renderer.js");
  assert.equal(pluralVariantName("Aroma"), "aromas");
  assert.equal(pluralVariantName("Color"), "colores");
  assert.equal(pluralVariantName("Ingrediente"), "ingredientes");
  assert.equal(pluralVariantName("Talla"), "tallas");
  assert.equal(pluralVariantName("Luz"), "luces");
});
