// @ts-check

/**
 * @file Pruebas de las pestañas de marca de la ficha: qué productos de la misma
 * marca se ofrecen, en qué orden y con qué rótulo, y el resumen de una marca
 * para el encabezado del catálogo.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { BRAND_LINES_MAX, brandKey, brandLines, brandSummary, lineLabel, singleBrandKey } from "../js/domain/brand-lines.js";
import { createCatalogRepository } from "../js/domain/catalog-repository.js";
import { makeProduct } from "./fixtures.js";

/** Un catálogo de aseo como el de la tienda: dos departamentos con sus líneas. */
const CATEGORIES = [
  { id: "cabello", name: "Cuidado del cabello" },
  { id: "shampoo", name: "Shampoo", parent: "cabello" },
  { id: "acondicionador", name: "Acondicionador", parent: "cabello" },
  { id: "tratamientos", name: "Tratamientos", parent: "cabello" },
  { id: "jabones", name: "Jabones y baño" },
  { id: "jabon-barra", name: "Jabones en barra", parent: "jabones" },
];

/**
 * @param {import("../js/types.js").Product[]} products
 */
function repositoryOf(products) {
  return createCatalogRepository(products, CATEGORIES);
}

/**
 * Los rótulos de las pestañas, con el que se está viendo entre corchetes.
 * @param {import("../js/domain/brand-lines.js").BrandLines} result
 * @returns {string[]}
 */
function labels(result) {
  return result.lines.map((line) => (line.current ? `[${line.label}]` : line.label));
}

// El catálogo llega con lo más nuevo delante (acondicionador antes que shampoo), como el de la tienda.
const conditioner = makeProduct({ id: "p043", name: "Savital Acondicionador", brand: "Savital", category: "acondicionador" });
const shampoo = makeProduct({ id: "p042", name: "Savital Shampoo", brand: "Savital", category: "shampoo" });
const treatment = makeProduct({ id: "p044", name: "Savital - Crema de peinar", brand: "Savital", category: "tratamientos" });
const soap = makeProduct({ id: "p045", name: "Savital Jabón de sábila", brand: "Savital", category: "jabon-barra" });
const headAndShoulders = makeProduct({ id: "p041", name: "Head & Shoulders", brand: "Head & Shoulders", category: "shampoo" });
const razor = makeProduct({ id: "p039", name: "Prestobarba", brand: "Núa", category: "jabon-barra" });

/* ------------------------------ La clave de una marca ------------------------------ */

test("dos productos son de la misma marca aunque esté escrita con otras mayúsculas o espacios de más", () => {
  assert.equal(brandKey("Savital"), brandKey("  savital "));
  assert.equal(brandKey("Head  &  Shoulders"), brandKey("head & shoulders"));
  assert.notEqual(brandKey("Savital"), brandKey("Savital Kids"));
  assert.equal(brandKey("   "), "");
});

/* ------------------------------ El rótulo de cada pestaña ------------------------------ */

test("el rótulo es el nombre sin la marca delante; si el nombre es solo la marca, su categoría", () => {
  assert.equal(lineLabel(shampoo, "Shampoo"), "Shampoo");
  assert.equal(lineLabel(treatment, "Tratamientos"), "Crema de peinar");
  assert.equal(lineLabel(headAndShoulders, "Shampoo"), "Shampoo");
  // Sin categoría conocida, el nombre: más vale repetir la marca que dejar la pestaña vacía.
  assert.equal(lineLabel(headAndShoulders, ""), "Head & Shoulders");
  // Escrito en minúsculas tras la marca: la pestaña empieza en mayúscula.
  assert.equal(lineLabel(makeProduct({ id: "a", name: "SAVITAL shampoo anticaspa", brand: "Savital" }), "Shampoo"), "Shampoo anticaspa");
});

test("la marca tiene que ser una palabra entera del nombre, y un nombre que no la lleva delante se deja entero", () => {
  // «Sol» es la marca, pero «Solar 50» no es «Sol» + «ar 50».
  assert.equal(lineLabel(makeProduct({ id: "a", name: "Solar 50", brand: "Sol" }), "Protección solar"), "Solar 50");
  assert.equal(lineLabel(makeProduct({ id: "b", name: "Sol Protector", brand: "Sol" }), "Protección solar"), "Protector");
  assert.equal(lineLabel(makeProduct({ id: "c", name: "Shampoo sin sulfatos 400 ml", brand: "Núa Botánica" }), "Shampoo"), "Shampoo sin sulfatos 400 ml");
  assert.equal(lineLabel(makeProduct({ id: "d", name: "Jabón", brand: "" }), "Jabones"), "Jabón");
});

/* ------------------------------ Las pestañas de una ficha ------------------------------ */

test("la ficha de un shampoo ofrece las demás líneas de su marca, en el orden de las categorías de la tienda", () => {
  const repository = repositoryOf([conditioner, shampoo, headAndShoulders, razor]);
  const result = brandLines(shampoo, repository);

  // Shampoo va antes que Acondicionador porque así están ordenadas las categorías, no por cuál se creó antes.
  assert.deepEqual(labels(result), ["[Shampoo]", "Acondicionador"]);
  assert.deepEqual(result.lines.map((line) => line.product.id), ["p042", "p043"]);
  assert.equal(result.brand, "Savital");
  assert.equal(result.total, 2);
  assert.deepEqual(result.brandNames, ["Savital"]);

  // Desde el acondicionador, las mismas pestañas con la otra marcada.
  assert.deepEqual(labels(brandLines(conditioner, repository)), ["Shampoo", "[Acondicionador]"]);
});

test("una marca con un solo producto, o un producto sin marca, no tiene pestañas", () => {
  const repository = repositoryOf([conditioner, headAndShoulders, razor, makeProduct({ id: "x", name: "Jabón", brand: "  " })]);
  assert.deepEqual(brandLines(headAndShoulders, repository).lines, []);
  assert.deepEqual(brandLines(conditioner, repository).lines, []);
  assert.equal(brandLines(conditioner, repository).total, 1);

  const noBrand = repository.byId.get("x");
  assert.ok(noBrand !== undefined);
  assert.deepEqual(brandLines(noBrand, repository).lines, []);
  assert.deepEqual(brandLines(noBrand, repository).brandNames, []);
});

test("primero van los productos del mismo departamento; los de otro, después", () => {
  const repository = repositoryOf([soap, conditioner, shampoo, treatment]);

  // Desde un producto de cabello: sus tres líneas de cabello y, al final, el jabón.
  assert.deepEqual(labels(brandLines(shampoo, repository)), ["[Shampoo]", "Acondicionador", "Crema de peinar", "Jabón de sábila"]);
  // Desde el jabón: él primero, y las de cabello detrás, en su orden.
  assert.deepEqual(labels(brandLines(soap, repository)), ["[Jabón de sábila]", "Shampoo", "Acondicionador", "Crema de peinar"]);
});

test("la marca se reconoce aunque esté escrita distinto en cada producto, y se filtra por todas sus formas", () => {
  const lower = makeProduct({ id: "p050", name: "savital crema para peinar", brand: "savital ", category: "tratamientos" });
  const repository = repositoryOf([shampoo, lower]);
  const result = brandLines(shampoo, repository);

  assert.deepEqual(labels(result), ["[Shampoo]", "Crema para peinar"]);
  assert.deepEqual([...result.brandNames].sort(), ["Savital", "savital "].sort());
});

test("dos productos que quedarían con el mismo rótulo se nombran enteros para distinguirlos", () => {
  const clear = makeProduct({ id: "h1", name: "Head & Shoulders", brand: "Head & Shoulders", category: "shampoo" });
  const men = makeProduct({ id: "h2", name: "Head & Shoulders Men", brand: "Head & Shoulders", category: "shampoo" });
  const twin = makeProduct({ id: "h3", name: "Head & Shoulders: Men", brand: "Head & Shoulders", category: "shampoo" });
  const repository = repositoryOf([clear, men, twin]);

  // «Men» sale dos veces: esos dos van con su nombre completo; el tercero conserva su rótulo corto.
  assert.deepEqual(labels(brandLines(clear, repository)), ["[Shampoo]", "Head & Shoulders Men", "Head & Shoulders: Men"]);
});

test(`con más de ${BRAND_LINES_MAX} productos se enseñan los primeros, y el que se está viendo nunca falta`, () => {
  const many = Array.from({ length: BRAND_LINES_MAX + 4 }, (_, index) =>
    makeProduct({ id: `n${String(index).padStart(2, "0")}`, name: `Casa Línea ${index + 1}`, brand: "Casa", category: "shampoo" }));
  const repository = repositoryOf(many);

  const first = brandLines(many[0], repository);
  assert.equal(first.lines.length, BRAND_LINES_MAX);
  assert.equal(first.total, BRAND_LINES_MAX + 4);
  assert.equal(first.lines[0].current, true);

  // El último del catálogo no cabía entre los primeros: ocupa el último sitio, marcado.
  const last = brandLines(many[many.length - 1], repository);
  assert.equal(last.lines.length, BRAND_LINES_MAX);
  assert.equal(last.lines[BRAND_LINES_MAX - 1].product.id, many[many.length - 1].id);
  assert.equal(last.lines.filter((line) => line.current).length, 1);
  assert.deepEqual(last.lines.slice(0, BRAND_LINES_MAX - 1).map((line) => line.product.id), many.slice(0, BRAND_LINES_MAX - 1).map((product) => product.id));
});

/* ------------------------------ El encabezado del catálogo ------------------------------ */

test("los filtros de marca son «una sola marca» aunque esté escrita de dos formas", () => {
  assert.equal(singleBrandKey(["Savital"]), "savital");
  assert.equal(singleBrandKey(["Savital", "savital "]), "savital");
  assert.equal(singleBrandKey(["Savital", "Head & Shoulders"]), null);
  assert.equal(singleBrandKey([]), null);
});

test("el resumen de una marca dice cuántos productos tiene, en qué líneas y desde qué precio", () => {
  const cheap = makeProduct({ id: "p042", name: "Savital Shampoo", brand: "Savital", category: "shampoo", price: 1000 });
  const dear = makeProduct({ id: "p043", name: "Savital Acondicionador", brand: "Savital", category: "acondicionador", price: 1250 });
  const second = makeProduct({ id: "p046", name: "Savital Shampoo Kids", brand: "Savital", category: "shampoo", price: 1400 });
  const repository = repositoryOf([dear, cheap, second, headAndShoulders]);

  assert.deepEqual(brandSummary("savital", repository), {
    name: "Savital",
    count: 3,
    // Cada línea una vez, en el orden de las categorías.
    lineNames: ["Shampoo", "Acondicionador"],
    minPrice: 1000,
  });
  assert.equal(brandSummary("no-existe", repository), null);
});
