// @ts-check

/**
 * @file Pruebas del catálogo exportable: escritor de PDF, distribución en páginas
 * y qué productos se enseñan con sus tipos al lado.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { skipWithout } from "./helpers/tools.js";
import { A4, createPdf, pdfLiteral, pdfTextString } from "../js/admin/catalog-export/pdf-writer.js";
import { familyCountLabel, productFamily } from "../js/admin/catalog-export/catalog-families.js";
import { PDF_A4, SOCIAL_4X5, paginate } from "../js/admin/catalog-export/catalog-layout.js";
import { makeProduct } from "./fixtures.js";

/** Un JPEG pequeño de muestra (124 × 175 px), para las páginas del PDF. */
const JPEG = new Uint8Array(readFileSync(new URL("./files/tiny.jpg", import.meta.url)));

test("pdfTextString y pdfLiteral codifican bien", () => {
  assert.equal(pdfTextString("Ñú"), "<FEFF00D100FA>");
  assert.equal(pdfLiteral("https://x.pe/a(b)"), "(https://x.pe/a\\(b\\))");
  assert.throws(() => pdfLiteral("https://x.pe/jabón"), /ASCII/);
});

test("createPdf genera un PDF válido con páginas, imagen y enlaces", { skip: skipWithout("qpdf", "python", "pypdf") }, () => {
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

/* ------------------------------ Familias: un producto con sus tipos ------------------------------ */

/**
 * Productos de mentira para la distribución: un número es una tarjeta normal;
 * un objeto `{ types: n }`, una familia con n tipos (`priced`: cada tipo dice su precio).
 * @param {number | { types: number, priced?: boolean }} item
 * @returns {import("../js/admin/catalog-export/catalog-layout.js").FamilyShape | null}
 */
function typesOf(item) {
  if (typeof item === "number") {
    return null;
  }
  return { members: item.types, priced: item.priced === true };
}

/**
 * Comprueba lo que debe cumplir cualquier distribución: nada invade cabecera ni
 * pie, nada se sale por los lados, ninguna página acaba en un título y dos
 * cosas no se pisan.
 * @param {import("../js/admin/catalog-export/catalog-layout.js").LaidOutPage<any>[]} pages
 * @param {import("../js/admin/catalog-export/catalog-layout.js").PageSpec} spec
 */
function assertSoundLayout(pages, spec) {
  for (const [pageIndex, page] of pages.entries()) {
    assert.ok(page.placements.length > 0, `página ${pageIndex + 1}: no hay páginas vacías`);
    const last = page.placements[page.placements.length - 1];
    assert.notEqual(last.kind, "section", `página ${pageIndex + 1}: no puede terminar en un título`);

    /** @type {Array<{ x: number, y: number, width: number, height: number, what: string }>} */
    const boxes = [];
    for (const placement of page.placements) {
      if (placement.kind === "family") {
        boxes.push({ ...placement.card, what: "tarjeta de familia" });
        for (const cell of placement.cells) {
          boxes.push({ ...cell, what: `celda ${cell.member}` });
        }
      } else {
        boxes.push({ x: placement.x, y: placement.y, width: placement.width, height: placement.height, what: placement.kind });
      }
    }
    for (const box of boxes) {
      assert.ok(box.y >= spec.header - 0.01, `página ${pageIndex + 1}: ${box.what} invade la cabecera`);
      assert.ok(box.y + box.height <= spec.height - spec.footer + 0.01, `página ${pageIndex + 1}: ${box.what} invade el pie`);
      assert.ok(box.x >= spec.margin - 0.01 && box.x + box.width <= spec.width - spec.margin + 0.01, `página ${pageIndex + 1}: ${box.what} se sale por un lado`);
    }
    for (let a = 0; a < boxes.length; a += 1) {
      for (let b = a + 1; b < boxes.length; b += 1) {
        const apart = boxes[a].x + boxes[a].width <= boxes[b].x + 0.01 || boxes[b].x + boxes[b].width <= boxes[a].x + 0.01
          || boxes[a].y + boxes[a].height <= boxes[b].y + 0.01 || boxes[b].y + boxes[b].height <= boxes[a].y + 0.01;
        assert.ok(apart, `página ${pageIndex + 1}: ${boxes[a].what} y ${boxes[b].what} se pisan`);
      }
    }
  }
}

test("una familia ocupa una fila entera: su tarjeta a la izquierda y una celda por tipo a la derecha", () => {
  for (const spec of [PDF_A4, SOCIAL_4X5]) {
    const pages = paginate([{ title: "Cabello", items: [{ types: 7 }] }], spec, typesOf);
    assertSoundLayout(pages, spec);
    assert.equal(pages.length, 1);

    const [section, family] = pages[0].placements;
    assert.equal(section.kind, "section");
    assert.ok(family.kind === "family");
    assert.equal(family.first, true);
    assert.equal(family.x, spec.margin);
    assert.equal(family.width, spec.width - spec.margin * 2);

    // La tarjeta mide lo mismo que la de cualquier producto y va en la primera columna.
    const cardWidth = (spec.width - spec.margin * 2 - spec.gap * (spec.columns - 1)) / spec.columns;
    assert.deepEqual(family.card, { x: spec.margin, y: family.y, width: cardWidth, height: spec.photo + spec.text });

    // Siete tipos, cada uno en su celda y en orden, todas a la derecha de la tarjeta.
    assert.deepEqual(family.cells.map((cell) => cell.member), [0, 1, 2, 3, 4, 5, 6]);
    assert.ok(family.cells.every((cell) => cell.x >= spec.margin + cardWidth + spec.gap - 0.01));
    assert.equal(new Set(family.cells.map((cell) => cell.y)).size, Math.ceil(7 / spec.familyColumns), `${spec.id}: filas de celdas`);
    // La foto de cada celda es cuadrada: el alto es el ancho más el rótulo.
    assert.ok(family.cells.every((cell) => Math.abs(cell.height - (cell.width + spec.familyLabel)) < 0.01));
  }
});

test("antes de una familia se cierra la fila que estaba a medias, y después las tarjetas siguen en una fila nueva", () => {
  const pages = paginate([{ title: "Cabello", items: [1, 2, { types: 3 }, 3, 4, 5, 6] }], PDF_A4, typesOf);
  assertSoundLayout(pages, PDF_A4);

  // Cada cosa con la fila en la que cae: la página y su altura dentro de ella.
  const placements = pages.flatMap((page, pageIndex) =>
    page.placements.filter((placement) => placement.kind !== "section").map((placement) => ({ ...placement, row: `${pageIndex}:${placement.y}` })));
  assert.deepEqual(placements.map((placement) => placement.kind), ["item", "item", "family", "item", "item", "item", "item"]);
  // Fila 1: dos tarjetas (queda un hueco); la familia, debajo; luego tres tarjetas y una más.
  const rows = [...new Set(placements.map((placement) => placement.row))];
  assert.equal(rows.length, 4);
  assert.deepEqual(placements.map((placement) => rows.indexOf(placement.row)), [0, 0, 1, 2, 2, 2, 3]);
  // Con pocos tipos, la familia mide lo que una tarjeta: no deja la fila más alta de la cuenta.
  const family = placements[2];
  assert.equal(family.height, PDF_A4.photo + PDF_A4.text);
});

test("una familia que no cabe en lo que queda de la página pasa entera a la siguiente, y su título no se queda solo", () => {
  // Una página de A4 admite tres filas de tarjetas con su título. Tras dos filas queda sitio para una tarjeta,
  // pero no para una familia de 15 tipos (tres filas de celdas).
  const spec = PDF_A4;
  const pages = paginate([
    { title: "Jabones", items: [1, 2, 3, 4, 5, 6] },
    { title: "Cabello", items: [{ types: 15 }, 7] },
  ], spec, typesOf);
  assertSoundLayout(pages, spec);
  assert.equal(pages.length, 2);

  // El título «Cabello» va con su familia a la segunda página, y no como «continuación».
  const second = pages[1].placements;
  assert.deepEqual(second.map((placement) => placement.kind), ["section", "family", "item"]);
  assert.ok(second[0].kind === "section" && second[0].title === "Cabello" && second[0].continued === false);
  assert.ok(pages[0].placements.every((placement) => placement.kind !== "section" || placement.title === "Jabones"));

  // La familia va entera: sus quince celdas en una sola parte.
  assert.ok(second[1].kind === "family" && second[1].first === true && second[1].cells.length === 15);
});

test("una familia con más tipos de los que caben en una página continúa en la siguiente, sin perder ni repetir ninguno", () => {
  for (const spec of [PDF_A4, SOCIAL_4X5]) {
    const types = spec.familyColumns * 12;
    const pages = paginate([{ title: "Cabello", items: [1, { types }, 2] }], spec, typesOf);
    assertSoundLayout(pages, spec);

    const parts = pages.flatMap((page) => page.placements).filter((placement) => placement.kind === "family");
    assert.ok(parts.length >= 2, `${spec.id}: la familia se reparte en varias páginas`);
    assert.deepEqual(parts.map((part) => (part.kind === "family" ? part.first : null)), [true, ...Array(parts.length - 1).fill(false)]);
    const members = parts.flatMap((part) => (part.kind === "family" ? part.cells.map((cell) => cell.member) : []));
    assert.deepEqual(members, Array.from({ length: types }, (_, index) => index));

    // Cada página nueva repite el título del departamento como continuación.
    const titles = pages.slice(1).map((page) => page.placements[0]);
    assert.ok(titles.every((title) => title.kind === "section" && title.continued === true));
    // Y las tarjetas de antes y después siguen estando, una vez cada una.
    assert.equal(pages.flatMap((page) => page.placements).filter((placement) => placement.kind === "item").length, 2);
  }
});

test("una familia que hay que partir empieza donde cabe una parte que valga la pena; si no, en una página nueva", () => {
  for (const spec of [PDF_A4, SOCIAL_4X5]) {
    // Doce filas de tipos: no cabe entera en ninguna página de ninguno de los dos formatos.
    const types = spec.familyColumns * 12;
    const oneRowOfCards = Array.from({ length: spec.columns }, (_, index) => index);
    const twoRowsOfCards = Array.from({ length: spec.columns * 2 }, (_, index) => index);

    /** @param {import("../js/admin/catalog-export/catalog-layout.js").LaidOutPage<any>[]} pages */
    const familyParts = (pages) => pages.map((page) => page.placements.filter((placement) => placement.kind === "family"));

    // Tras una sola fila de tarjetas queda más de media página: la familia empieza ahí mismo.
    const early = paginate([{ title: "Cabello", items: [...oneRowOfCards, { types }] }], spec, typesOf);
    assertSoundLayout(early, spec);
    assert.equal(familyParts(early)[0].length, 1, `${spec.id}: empieza en la primera página`);

    // Tras dos filas solo cabría una fracción pequeña: empieza en la página siguiente, con su tarjeta y
    // todas las filas que entran en una página, y la primera página se queda con sus tarjetas.
    const late = paginate([{ title: "Cabello", items: [...twoRowsOfCards, { types }] }], spec, typesOf);
    assertSoundLayout(late, spec);
    assert.deepEqual(late[0].placements.map((placement) => placement.kind), ["section", ...twoRowsOfCards.map(() => "item")]);
    const [title, firstPart] = late[1].placements;
    assert.ok(title.kind === "section" && title.continued === true);
    assert.ok(firstPart.kind === "family" && firstPart.first === true);
    const earlyFirstPart = familyParts(early)[0][0];
    assert.ok(earlyFirstPart.kind === "family" && firstPart.cells.length > earlyFirstPart.cells.length);
    // En ningún caso se pierde ni se repite un tipo.
    for (const pages of [early, late]) {
      const members = familyParts(pages).flat().flatMap((part) => (part.kind === "family" ? part.cells.map((cell) => cell.member) : []));
      assert.deepEqual(members, Array.from({ length: types }, (_, index) => index));
    }
  }
});

test("con pocos tipos las fotos crecen hasta la altura de la foto de la tarjeta, y nunca más", () => {
  for (const spec of [PDF_A4, SOCIAL_4X5]) {
    /**
     * La primera celda de una familia con tantos tipos.
     * @param {number} types
     */
    const firstCell = (types) => {
      const family = paginate([{ title: "Cabello", items: [{ types }] }], spec, typesOf)[0].placements[1];
      assert.ok(family.kind === "family");
      return { cell: family.cells[0], family };
    };

    const widths = Array.from({ length: spec.familyColumns + 3 }, (_, index) => firstCell(index + 1).cell.width);
    // Cuantos más tipos, más pequeñas (o iguales); a partir del máximo por fila ya no encogen.
    for (let index = 1; index < widths.length; index += 1) {
      assert.ok(widths[index] <= widths[index - 1] + 0.01, `${spec.id}: ${index + 1} tipos no pueden salir más grandes que ${index}`);
    }
    assert.ok(widths[0] > widths[spec.familyColumns - 1] * 1.3, `${spec.id}: con un tipo la foto es bastante más grande que con ${spec.familyColumns}`);
    assert.equal(widths[spec.familyColumns - 1], widths[spec.familyColumns + 2]);
    // La foto de un tipo (cuadrada, de lado el ancho de la celda) nunca es más alta que la de la tarjeta.
    assert.ok(widths.every((width) => width <= spec.photo + 0.01));

    // Hasta llenar una fila, la familia mide lo que una tarjeta y sus fotos empiezan a la altura de la de la tarjeta.
    for (let types = 1; types <= spec.familyColumns; types += 1) {
      const { cell, family } = firstCell(types);
      assert.equal(family.height, spec.photo + spec.text, `${spec.id}: ${types} tipos`);
      assert.equal(cell.y, family.card.y);
    }
    // Tampoco con precio en cada celda se sale de su fila.
    const pricedFew = paginate([{ title: "Cabello", items: [{ types: 2, priced: true }, 1] }], spec, typesOf);
    assertSoundLayout(pricedFew, spec);
    assert.equal(pricedFew[0].placements[1].height, spec.photo + spec.text);
  }
});

test("mezcla de tarjetas y familias en los dos formatos: todo cabe y cada producto sale una sola vez", () => {
  for (const spec of [PDF_A4, SOCIAL_4X5]) {
    const groups = [
      { title: "Jabones", items: [1, 2, 3, 4, 5, 6, 7] },
      { title: "Cabello", items: [{ types: 7 }, { types: 9 }, { types: 14 }, 8, 9, 10, 11, 12, 13] },
      { title: "Afeitado", items: [14, { types: 1 }, 15, { types: 2 }] },
      { title: "Packs", items: [{ types: 31 }] },
    ];
    const pages = paginate(groups, spec, typesOf);
    assertSoundLayout(pages, spec);

    const placements = pages.flatMap((page) => page.placements);
    assert.equal(placements.filter((placement) => placement.kind === "item").length, 15);
    const firstParts = placements.filter((placement) => placement.kind === "family" && placement.first);
    assert.equal(firstParts.length, 6);
    const cells = placements.flatMap((placement) => (placement.kind === "family" ? placement.cells : []));
    assert.equal(cells.length, 7 + 9 + 14 + 1 + 2 + 31);
  }
});

test("sin familias, la distribución es la de siempre", () => {
  const groups = [{ title: "Jabones", items: Array.from({ length: 10 }, (_, index) => index) }, { title: "Toallas", items: [10, 11] }];
  for (const spec of [PDF_A4, SOCIAL_4X5]) {
    assert.deepEqual(paginate(groups, spec, () => null), paginate(groups, spec));
    assert.deepEqual(paginate(groups, spec, () => ({ members: 0, priced: false })), paginate(groups, spec));
    assertSoundLayout(paginate(groups, spec), spec);
  }
});

test("cuando cada tipo dice su precio, sus celdas ganan una línea y lo de debajo se corre", () => {
  for (const spec of [PDF_A4, SOCIAL_4X5]) {
    const types = spec.familyColumns * 2;
    const plain = paginate([{ title: "Cabello", items: [{ types }, 1] }], spec, typesOf);
    const priced = paginate([{ title: "Cabello", items: [{ types, priced: true }, 1] }], spec, typesOf);
    assertSoundLayout(priced, spec);

    const plainFamily = plain[0].placements[1];
    const pricedFamily = priced[0].placements[1];
    assert.ok(plainFamily.kind === "family" && pricedFamily.kind === "family");
    // Cada celda, una línea más alta; el ancho (y la foto) no cambian.
    assert.ok(Math.abs(pricedFamily.cells[0].height - plainFamily.cells[0].height - spec.familyPrice) < 0.01);
    assert.equal(pricedFamily.cells[0].width, plainFamily.cells[0].width);
    // Dos filas de celdas: la familia entera crece dos líneas, y la tarjeta de después baja lo mismo.
    assert.ok(Math.abs(pricedFamily.height - plainFamily.height - spec.familyPrice * 2) < 0.01);
    const after = (/** @type {typeof plain} */ pages) => pages[0].placements[2].y;
    assert.ok(Math.abs(after(priced) - after(plain) - spec.familyPrice * 2) < 0.01);
  }
});

/* ------------------------------ Qué producto es una familia ------------------------------ */

/**
 * Un shampoo con cuatro tipos, cada uno con su foto.
 * @param {Partial<import("../js/types.js").Product>} [changes]
 */
function shampooWithTypes(changes = {}) {
  return makeProduct({
    id: "shampoo",
    name: "Shampoo de sábila",
    price: 1000,
    variantName: "Tipo",
    variants: [
      { id: "a", label: "Anticaspa", image: "a-800.webp", thumbnail: "a-480.webp" },
      { id: "b", label: "Colágeno", image: "b-800.webp", thumbnail: "b-480.webp" },
      { id: "c", label: "Multióleos", image: "c-800.webp", thumbnail: "c-480.webp" },
      { id: "d", label: "Sérum", image: "d-800.webp", thumbnail: "d-480.webp" },
    ],
    ...changes,
  });
}

const WITH_TYPES = Object.freeze({ showTypes: true, includeSoldOut: false });

test("un producto con tipos que tienen foto se enseña con todos ellos, en su orden", () => {
  const family = productFamily(shampooWithTypes(), WITH_TYPES);
  assert.ok(family !== null);
  assert.deepEqual(family.members.map((variant) => variant.label), ["Anticaspa", "Colágeno", "Multióleos", "Sérum"]);
  // Todos cuestan lo mismo: el precio de la tarjeta lo dice todo.
  assert.equal(family.priced, false);
});

test("no es familia: sin la opción, con una sola variante o con variantes sin foto", () => {
  // La casilla «Mostrar los tipos» desmarcada.
  assert.equal(productFamily(shampooWithTypes(), { showTypes: false, includeSoldOut: false }), null);
  // Un producto sin opciones (una variante «única»).
  assert.equal(productFamily(makeProduct({ id: "jabon" }), WITH_TYPES), null);
  // Aromas que solo tienen nombre o un color: sus nombres ya caben en la tarjeta.
  const aromas = makeProduct({ id: "gel", variantName: "Aroma", variants: [{ id: "l", label: "Lavanda", color: "#b9a7d6" }, { id: "c", label: "Coco" }] });
  assert.equal(productFamily(aromas, WITH_TYPES), null);
});

test("basta con que un tipo tenga foto: los demás salen con la del producto", () => {
  const product = shampooWithTypes({ variants: [{ id: "a", label: "Anticaspa", image: "a-800.webp" }, { id: "b", label: "Colágeno" }] });
  const family = productFamily(product, WITH_TYPES);
  assert.ok(family !== null);
  assert.deepEqual(family.members.map((variant) => variant.id), ["a", "b"]);
});

test("los tipos agotados no se anuncian, salvo que se pida incluir lo agotado", () => {
  const base = shampooWithTypes();
  const product = { ...base, variants: base.variants.map((variant) => (variant.id === "b" || variant.id === "d" ? { ...variant, soldOut: true } : variant)) };

  const available = productFamily(product, WITH_TYPES);
  assert.ok(available !== null);
  assert.deepEqual(available.members.map((variant) => variant.label), ["Anticaspa", "Multióleos"]);

  const everything = productFamily(product, { showTypes: true, includeSoldOut: true });
  assert.ok(everything !== null);
  assert.deepEqual(everything.members.map((variant) => variant.label), ["Anticaspa", "Colágeno", "Multióleos", "Sérum"]);

  // Queda un solo tipo libre: sigue siendo familia (es justo el que hay que enseñar).
  const oneLeft = { ...base, variants: base.variants.map((variant) => (variant.id === "a" ? variant : { ...variant, soldOut: true })) };
  const single = productFamily(oneLeft, WITH_TYPES);
  assert.ok(single !== null);
  assert.deepEqual(single.members.map((variant) => variant.label), ["Anticaspa"]);

  // Todos agotados y sin pedir lo agotado: no hay nada que enseñar al lado.
  const none = { ...base, variants: base.variants.map((variant) => ({ ...variant, soldOut: true })) };
  assert.equal(productFamily(none, WITH_TYPES), null);
});

test("cada tipo dice su precio solo cuando no todos los que salen cuestan lo mismo", () => {
  const base = shampooWithTypes();
  // «Sérum» cuesta más que los demás.
  const dearer = { ...base, variants: base.variants.map((variant) => (variant.id === "d" ? { ...variant, price: 1490 } : variant)) };
  assert.equal(productFamily(dearer, WITH_TYPES)?.priced, true);

  // Un precio propio que coincide con el del producto no cambia nada.
  const same = { ...base, variants: base.variants.map((variant) => (variant.id === "d" ? { ...variant, price: 1000 } : variant)) };
  assert.equal(productFamily(same, WITH_TYPES)?.priced, false);

  // El único de otro precio está agotado y no sale: los que se ven cuestan igual.
  const dearerSoldOut = { ...base, variants: base.variants.map((variant) => (variant.id === "d" ? { ...variant, price: 1490, soldOut: true } : variant)) };
  assert.equal(productFamily(dearerSoldOut, WITH_TYPES)?.priced, false);
  assert.equal(productFamily(dearerSoldOut, { showTypes: true, includeSoldOut: true })?.priced, true);
});

test("familyCountLabel dice cuántos tipos enseña, con el nombre que les da el producto", () => {
  assert.equal(familyCountLabel(shampooWithTypes(), 14), "14 tipos");
  assert.equal(familyCountLabel(shampooWithTypes(), 1), "1 tipo");
  assert.equal(familyCountLabel(shampooWithTypes({ variantName: "Presentación" }), 3), "3 presentaciones");
  assert.equal(familyCountLabel(shampooWithTypes({ variantName: "Presentación" }), 1), "1 presentación");
  assert.equal(familyCountLabel(shampooWithTypes({ variantName: "Color" }), 2), "2 colores");
  // Sin nombre para lo que cambia: «opciones».
  assert.equal(familyCountLabel(shampooWithTypes({ variantName: " " }), 5), "5 opciones");
  assert.equal(familyCountLabel(shampooWithTypes({ variantName: "" }), 1), "1 opción");
});

test("pluralVariantName pluraliza en español", async () => {
  const { pluralVariantName } = await import("../js/domain/variant-kinds.js");
  assert.equal(pluralVariantName("Aroma"), "aromas");
  assert.equal(pluralVariantName("Color"), "colores");
  assert.equal(pluralVariantName("Ingrediente"), "ingredientes");
  assert.equal(pluralVariantName("Talla"), "tallas");
  assert.equal(pluralVariantName("Luz"), "luces");
  // Los nombres que ofrece el panel, y uno escrito a mano que pierde el acento.
  assert.equal(pluralVariantName("Tipo"), "tipos");
  assert.equal(pluralVariantName("Presentación"), "presentaciones");
  assert.equal(pluralVariantName("Tamaño"), "tamaños");
  assert.equal(pluralVariantName("Versión"), "versiones");
  assert.equal(pluralVariantName("Sabor"), "sabores");
  assert.equal(pluralVariantName(" "), "opciones");
});
