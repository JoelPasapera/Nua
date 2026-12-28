// @ts-check

/**
 * @file Pruebas de ofertas con fecha, precios en bloque e importación desde Excel/CSV.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addDays, effectivePrice, formatSaleEnd, isSaleActive, isValidDate, todayInLima } from "../js/domain/sale-window.js";
import { applyAction, applyChanges, planBulk, roundPrice } from "../js/admin/bulk/price-ops.js";
import { parseCsv } from "../js/admin/import/csv-reader.js";
import { columnIndex, readXlsx } from "../js/admin/import/xlsx-reader.js";
import { writeXlsx } from "../js/admin/import/xlsx-writer.js";
import { catalogRows } from "../js/admin/import/catalog-sheet.js";
import { applyImport, detectColumns, findHeaderRow, parseDate, parsePrice, parseStock, planImport, resolveCategory } from "../js/admin/import/import-plan.js";
import { priceOrder } from "../server/checkout.js";
import { buildProductPage } from "../server/store-page.js";
import { readCatalog } from "../server/catalog-view.js";
import { CATEGORIES, makeProduct } from "./fixtures.js";
import { skipWithout } from "./helpers/tools.js";
import { parseCatalog } from "../js/data/catalog-loader.js";
import { blankProduct } from "../js/admin/admin-state.js";

/* ---------------------------- Ofertas con fecha ---------------------------- */

test("la oferta vale hasta el final del día en Lima", () => {
  const fields = { price: 1000, compareAt: 1500, saleEndsAt: "2026-12-06" };
  // 6 dic 23:59 en Lima = 7 dic 04:59 UTC.
  assert.deepEqual(effectivePrice(fields, new Date("2026-12-07T04:59:00Z")), fields);
  assert.deepEqual(effectivePrice(fields, new Date("2026-12-07T05:00:01Z")), { price: 1500 });
  assert.deepEqual(effectivePrice({ price: 1000, compareAt: 1500 }, new Date("2030-01-01")), { price: 1000, compareAt: 1500 });
  assert.equal(isSaleActive(undefined), true);
  assert.equal(todayInLima(new Date("2026-12-07T03:00:00Z")), "2026-12-06");
  assert.equal(addDays("2026-12-30", 3), "2027-01-02");
  assert.equal(formatSaleEnd("2026-12-06"), "domingo 6 de diciembre");
  assert.equal(isValidDate("2026-02-31"), false);
});

test("tienda, cobro y página para compartir vuelven juntos al precio normal", () => {
  const raw = {
    id: "p1", slug: "jabon", name: "Jabón", brand: "Núa", category: "c", price: 1000, compareAt: 1500, saleEndsAt: "2020-01-01",
    stock: 5, rating: 0, reviews: 0, createdAt: "2026-01-01", description: "", images: ["a.webp"], tags: [],
    shareImage: "assets/x/compartir-p1.jpg",
  };
  const catalog = { categories: [{ id: "c", name: "C" }], products: [raw] };

  const loaded = parseCatalog(catalog).products[0];
  assert.equal(loaded.price, 1500);
  assert.equal(loaded.compareAt, undefined);

  assert.equal(priceOrder(catalog, [{ productId: "p1", variantId: "unica", qty: 1 }]).totalCents, 1500);

  const template = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const html = /** @type {string} */ (buildProductPage(template, readCatalog(catalog), "jabon", "https://nua.pages.dev"));
  assert.match(html, /"price":"15\.00"/);
  // La tarjeta guardada mostraba el precio de oferta: ya no se usa.
  assert.equal(html.includes("compartir-p1.jpg"), false);

  const future = { ...raw, saleEndsAt: "2099-01-01" };
  assert.equal(parseCatalog({ ...catalog, products: [future] }).products[0].price, 1000);
  assert.match(/** @type {string} */ (buildProductPage(template, readCatalog({ ...catalog, products: [future] }), "jabon", "https://nua.pages.dev")), /Oferta hasta el/);
});

/* ---------------------------- Precios en bloque ---------------------------- */

test("roundPrice redondea a .90, a 10 céntimos o al céntimo", () => {
  assert.equal(roundPrice(1234, "ninety"), 1190);
  assert.equal(roundPrice(1260, "ninety"), 1290);
  assert.equal(roundPrice(1290, "ninety"), 1290);
  assert.equal(roundPrice(1234, "ten"), 1230);
  assert.equal(roundPrice(1234.4, "none"), 1234);
  assert.equal(roundPrice(20, "ninety"), 90);
  assert.equal(roundPrice(2241, "ninety", "down"), 2190);
  assert.equal(roundPrice(1239, "ten", "down"), 1230);
});

test("applyAction sube, pone en oferta y quita ofertas", () => {
  assert.deepEqual(applyAction({ price: 1290 }, { kind: "adjust", mode: "percent", value: 10, rounding: "ninety" }), { price: 1390 });
  assert.deepEqual(applyAction({ price: 1290 }, { kind: "adjust", mode: "amount", value: -100, rounding: "none" }), { price: 1190 });
  // En oferta: sube el normal y se conserva el mismo % de descuento y la fecha.
  assert.deepEqual(
    applyAction({ price: 1000, compareAt: 2000, saleEndsAt: "2026-12-06" }, { kind: "adjust", mode: "percent", value: 10, rounding: "none" }),
    { price: 1100, compareAt: 2200, saleEndsAt: "2026-12-06" },
  );
  assert.deepEqual(applyAction({ price: 2490 }, { kind: "sale", percent: 20, endsAt: "2026-12-06", rounding: "ninety" }), { price: 1990, compareAt: 2490, saleEndsAt: "2026-12-06" });
  // Re-ofertar parte del precio normal, no del de oferta.
  assert.deepEqual(applyAction({ price: 1990, compareAt: 2490 }, { kind: "sale", percent: 10, endsAt: null, rounding: "ninety" }), { price: 2190, compareAt: 2490 });
  assert.deepEqual(applyAction({ price: 1990, compareAt: 2490, saleEndsAt: "2026-12-06" }, { kind: "endSale" }), { price: 2490 });
});

test("planBulk filtra por departamento y applyChanges aplica", () => {
  const categories = [{ id: "cabello", name: "Cabello" }, { id: "shampoo", name: "Shampoo", parent: "cabello" }, { id: "jabon", name: "Jabón" }];
  const products = [
    { ...blankProduct("p1", "shampoo"), name: "Shampoo", price: 2490 },
    { ...blankProduct("p2", "jabon"), name: "Jabón", price: 1290 },
    { ...blankProduct("p3", "shampoo"), name: "Agotado", price: 1990, stock: 0 },
  ];
  const changes = planBulk(products, categories, { categoryId: "cabello", onlyInStock: true }, { kind: "sale", percent: 20, endsAt: null, rounding: "ninety" });
  assert.deepEqual(changes.map((change) => change.id), ["p1"]);
  const next = applyChanges(products, changes);
  assert.equal(next[0].price, 1990);
  assert.equal(next[0].compareAt, 2490);
  assert.equal(next[1], products[1]);
});

/* ---------------------------- Lectura de hojas ---------------------------- */

test("parseCsv detecta «;» y respeta comillas", () => {
  const rows = parseCsv('﻿Nombre;Precio;Nota\n"Jabón; avena";14,50;"dice ""hola"""\r\nShampoo;24.9;\n');
  assert.deepEqual(rows, [["Nombre", "Precio", "Nota"], ["Jabón; avena", "14,50", 'dice "hola"'], ["Shampoo", "24.9", ""]]);
});

test("readXlsx lee un Excel hecho con openpyxl (textos compartidos, números, huecos y fecha)", async () => {
  assert.equal(columnIndex("AB12"), 27);
  // tests/files/proveedor.xlsx: una lista de precios de muestra escrita con openpyxl, con título arriba,
  // precios en varios formatos, una fecha de Excel y filas sueltas.
  const rows = await readXlsx(new Uint8Array(readFileSync(new URL("./files/proveedor.xlsx", import.meta.url))));
  assert.equal(rows[0][0], "LISTA DE PRECIOS NOVIEMBRE");
  assert.deepEqual(rows[2], ["Cód.", "Descripción", "Precio S/", "Stock", "Marca", "Categoría", "Oferta hasta"]);
  assert.deepEqual(rows[3].slice(0, 4), ["X-1", "Jabón artesanal en barra 100 g", "13.9", "80"]);
  assert.equal(rows[5][1], "Toalla de mano & cara <algodón>");
  assert.equal(parseDate(rows[4][6]), "2026-12-06");
  assert.equal(rows[9][1], "Fila suelta");
});

/**
 * El catálogo de muestra, escrito como Excel.
 * @returns {Promise<Uint8Array>}
 */
async function sampleCatalogXlsx() {
  const categories = [{ id: "cabello", name: "Cuidado del cabello" }, { id: "shampoo", name: "Shampoo", parent: "cabello" }];
  const products = [{ ...blankProduct("p1", "shampoo"), name: "Shampoo «romero» & menta", price: 2490, compareAt: 2990, saleEndsAt: "2026-12-06", stock: 7 }];
  const blob = await writeXlsx(catalogRows(products, categories), { sheetName: "Productos", widths: [10, 40], moneyColumns: new Set([4, 5]) });
  return new Uint8Array(await blob.arrayBuffer());
}

test("writeXlsx crea un Excel que el lector propio relee igual", async () => {
  const own = await readXlsx(await sampleCatalogXlsx());
  assert.equal(own[1][1], "Shampoo «romero» & menta");
  assert.equal(own[1][4], "24.9");
});

test("writeXlsx crea un Excel que openpyxl abre", { skip: skipWithout("python", "openpyxl") }, async () => {
  const file = join(mkdtempSync(join(tmpdir(), "xlsx-")), "c.xlsx");
  writeFileSync(file, await sampleCatalogXlsx());

  const script = "import sys, json, openpyxl\nws = openpyxl.load_workbook(sys.argv[1]).active\nprint(json.dumps([[c for c in r] for r in ws.iter_rows(values_only=True)], default=str))";
  const viaPython = JSON.parse(execFileSync("python3", ["-c", script, file]).toString());
  assert.deepEqual(viaPython[1], ["p1", "Shampoo «romero» & menta", "Cuidado del cabello > Shampoo", "Núa", 24.9, 29.9, "2026-12-06", 7, null]);
});

/* ---------------------------- Interpretar y planificar ---------------------------- */

test("parsePrice, parseStock y parseDate entienden formatos peruanos y de Excel", () => {
  assert.equal(parsePrice("S/ 14.50"), 1450);
  assert.equal(parsePrice("S/.14,5"), 1450);
  assert.equal(parsePrice("1,234.50"), 123450);
  assert.equal(parsePrice("1.234,50"), 123450);
  assert.equal(parsePrice("1,234"), 123400);
  assert.equal(parsePrice("13.899999999999999"), 1390);
  assert.equal(parsePrice("gratis"), null);
  assert.equal(parseStock("12 und"), 12);
  assert.equal(parseStock("-3"), 0);
  assert.equal(parseDate("6/12/2026"), "2026-12-06");
  assert.equal(parseDate("46362"), "2026-12-06");
  assert.equal(parseDate("31/02/2026"), null);
});

test("detectColumns reconoce encabezados de proveedor y findHeaderRow salta el título", () => {
  const rows = [["LISTA"], [], ["Cód.", "Descripción", "Precio S/", "Stock", "Marca", "Categoría", "Oferta hasta"]];
  assert.equal(findHeaderRow(rows), 2);
  const mapping = detectColumns(rows[2]);
  assert.deepEqual(
    { code: mapping.code, name: mapping.name, price: mapping.price, stock: mapping.stock, brand: mapping.brand, category: mapping.category, saleEndsAt: mapping.saleEndsAt, description: mapping.description },
    { code: 0, name: 1, price: 2, stock: 3, brand: 4, category: 5, saleEndsAt: 6, description: -1 },
  );
  const ours = detectColumns(["Código", "Nombre", "Categoría", "Marca", "Precio", "Precio anterior", "Oferta hasta", "Stock", "Descripción"]);
  assert.equal(ours.compareAt, 5);
  assert.equal(ours.description, 8);
});

test("planImport actualiza por nombre o código, crea, quita ofertas e informa lo ignorado", () => {
  const categories = [{ id: "cabello", name: "Cuidado del cabello" }, { id: "shampoo", name: "Shampoo", parent: "cabello" }, { id: "toallas", name: "Toallas" }];
  assert.equal(resolveCategory("cuidado del cabello > SHAMPOO", categories), "shampoo");
  const products = [
    { ...blankProduct("p001", "shampoo"), name: "Jabón artesanal en barra 100 g", slug: "jabon", price: 1290, stock: 100 },
    { ...blankProduct("p002", "shampoo"), name: "Shampoo sin sulfatos", slug: "shampoo", price: 2690, compareAt: 3190, stock: 9 },
  ];
  const header = ["Código", "Nombre", "Precio", "Precio anterior", "Stock", "Categoría"];
  const mapping = detectColumns(header);
  const rows = [
    ["", "jabon artesanal en barra 100 G", "13.9", "", "80", ""],
    ["P002", "Shampoo sin sulfatos", "26.90", "", "9", ""],
    ["", "Toalla grande", "39,90", "49.90", "4", "Toallas"],
    ["", "Toalla grande", "39,90", "", "4", ""],
    ["", "Sin precio", "", "", "", ""],
    ["", "Precio raro", "gratis", "", "", ""],
  ];
  const plan = planImport(rows, 2, mapping, products, categories, { createNew: true, fallbackCategory: "toallas" });
  assert.deepEqual(plan.updates.map((update) => [update.id, update.changes.map((change) => change.field)]), [
    ["p001", ["price", "stock"]],
    ["p002", ["compareAt"]],
  ]);
  assert.equal(plan.updates[1].clearOffer, true);
  assert.deepEqual(plan.creations.map((creation) => [creation.name, creation.fields.price, creation.fields.compareAt, creation.fields.category]), [["Toalla grande", 3990, 4990, "toallas"]]);
  assert.deepEqual(plan.skipped.map((skip) => skip.row), [5, 6, 7]);

  const next = applyImport(products, plan);
  assert.equal(next.length, 3);
  assert.equal(next[0].id, "p003");
  assert.equal(next[0].slug, "toalla-grande");
  assert.equal(next[0].images.length, 0);
  assert.equal(next[1].price, 1390);
  assert.equal(next[2].compareAt, undefined);

  const noCreate = planImport(rows, 2, mapping, products, categories, { createNew: false, fallbackCategory: "toallas" });
  assert.equal(noCreate.creations.length, 0);
});

test("ida y vuelta: exportar, cambiar en la hoja e importar solo cambia lo tocado", async () => {
  const categories = [{ id: "cabello", name: "Cuidado del cabello" }, { id: "shampoo", name: "Shampoo", parent: "cabello" }];
  const products = [
    { ...blankProduct("p1", "shampoo"), name: "A", slug: "a", price: 1000, compareAt: 1500, saleEndsAt: "2026-12-06", stock: 3, description: "x" },
    { ...blankProduct("p2", "shampoo"), name: "B", slug: "b", price: 2000, stock: 4 },
  ];
  const sheet = catalogRows(products, categories).map((row) => row.map((value) => (value === null ? "" : String(value))));
  sheet[2][4] = "21.5";
  const plan = planImport(sheet.slice(1), 2, detectColumns(sheet[0]), products, categories, { createNew: true, fallbackCategory: "shampoo" });
  assert.equal(plan.unchanged, 1);
  assert.deepEqual(plan.updates.map((update) => [update.id, update.patch]), [["p2", { price: 2150 }]]);
});

test("subir o bajar precios mueve también los precios propios de las variantes y el precio por mayor", () => {
  const shampoo = makeProduct({
    id: "s",
    price: 1700,
    variants: [{ id: "g", label: "375 ml" }, { id: "c", label: "180 ml", price: 1000 }],
    wholesale: [{ minQty: 6, price: 1600 }, { minQty: 12, price: 1500 }],
  });
  const soap = makeProduct({ id: "j", price: 500 });
  const scope = { categoryId: "", onlyInStock: false };

  // +10 % sin redondeo: todo sube en la misma proporción.
  const up = planBulk([shampoo, soap], CATEGORIES, scope, { kind: "adjust", mode: "percent", value: 10, rounding: "none" });
  assert.deepEqual(up.find((change) => change.id === "s")?.variantPrices, { c: 1100 });
  assert.deepEqual(up.find((change) => change.id === "s")?.wholesale, [{ minQty: 6, price: 1760 }, { minQty: 12, price: 1650 }]);
  assert.equal(up.find((change) => change.id === "j")?.variantPrices, undefined);

  const [raised, raisedSoap] = applyChanges([shampoo, soap], up);
  assert.equal(raised.price, 1870);
  assert.deepEqual(raised.variants, [{ id: "g", label: "375 ml" }, { id: "c", label: "180 ml", price: 1100 }]);
  assert.deepEqual(raised.wholesale, [{ minQty: 6, price: 1760 }, { minQty: 12, price: 1650 }]);
  assert.equal(raisedSoap.price, 550);
  // El original no se toca.
  assert.equal(shampoo.variants[1].price, 1000);

  // Con redondeo a .90 dos escalones pueden quedar iguales: el que ya no rebaja se quita.
  const rounded = planBulk([shampoo], CATEGORIES, scope, { kind: "adjust", mode: "amount", value: 50, rounding: "ninety" });
  const [after] = applyChanges([shampoo], rounded);
  assert.equal(after.price, 1790);
  assert.deepEqual(after.wholesale, [{ minQty: 6, price: 1690 }, { minQty: 12, price: 1590 }]);

  // Poner en oferta solo toca el precio del producto: las variantes con precio propio no cambian.
  const sale = planBulk([shampoo], CATEGORIES, scope, { kind: "sale", percent: 10, endsAt: null, rounding: "none" });
  assert.equal(sale[0].variantPrices, undefined);
  assert.deepEqual(applyChanges([shampoo], sale)[0].variants, shampoo.variants);
});
