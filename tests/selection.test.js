// @ts-check

/**
 * @file Pruebas de la selección múltiple del panel: qué productos cuentan
 * como «de ejemplo», el marcado por tramos y los cambios en bloque (eliminar,
 * mover de categoría y agotar).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { changedCount, idsBetween, movedToCategory, soldOut, withoutProducts } from "../js/admin/bulk/selection-ops.js";
import { isSampleProduct, sampleProductIds } from "../js/domain/sample-catalog.js";
import { randomSuffix } from "../js/admin/slug.js";
import { photoFileName } from "../js/domain/photo-name.js";
import { makeProduct } from "./fixtures.js";

const sample = makeProduct({ id: "p001", name: "Jabón artesanal", images: ["assets/productos/jabon-artesanal-en-barra/lavanda.webp", "assets/productos/jabon-artesanal-en-barra/grupo.webp"] });
const own = makeProduct({ id: "p041", name: "Shampoo", images: ["assets/productos/p041/5k486l.fondo.webp"], category: "shampoo", stock: 7 });
const mixed = makeProduct({ id: "p005", name: "Gel de ducha", images: ["assets/productos/gel-de-ducha/aloe.webp", "assets/productos/gel-de-ducha/3a0n53.webp"] });
const draft = makeProduct({ id: "p043", name: "", images: [] });

test("productos de ejemplo: los que solo tienen las fotos de muestra", () => {
  assert.equal(isSampleProduct(sample), true);
  assert.equal(isSampleProduct(own), false, "una foto subida desde el panel es del dueño");
  assert.equal(isSampleProduct(mixed), false, "si ya le subió una foto propia, es un producto suyo");
  assert.equal(isSampleProduct(draft), false, "un borrador sin fotos no es un ejemplo");
  assert.deepEqual(sampleProductIds([own, sample, mixed, draft]), ["p001"]);
});

test("las fotos que sube el panel nunca se confunden con las de muestra", () => {
  // El nombre al azar empieza siempre por una cifra; los de muestra son palabras.
  for (let attempt = 0; attempt < 300; attempt += 1) {
    const name = photoFileName(randomSuffix(), "webp", attempt % 2 === 0);
    assert.match(name, /^\d/, name);
    assert.equal(isSampleProduct(makeProduct({ id: "x", images: [`assets/productos/x/${name}`] })), false, name);
  }
});

test("las fotos de muestra del catálogo de ejemplo se reconocen todas", () => {
  // Los nombres salen del estudio de renders (tools/estudio-3d): tomas, aromas y colores.
  const studio = readFileSync(new URL("../tools/estudio-3d/catalog_def.py", import.meta.url), "utf8");
  for (const name of ["lavanda", "aloe", "coco", "menta", "avena"]) {
    assert.ok(studio.includes(`"${name}"`), `el estudio define la variante ${name}`);
    assert.equal(isSampleProduct(makeProduct({ id: "x", images: [`assets/productos/x/${name}.webp`, "assets/productos/x/grupo.webp"] })), true, name);
  }
});

test("marcar un tramo de la lista, en los dos sentidos", () => {
  const visible = ["a", "b", "c", "d", "e"];
  assert.deepEqual(idsBetween(visible, "b", "d"), ["b", "c", "d"]);
  assert.deepEqual(idsBetween(visible, "d", "b"), ["b", "c", "d"]);
  assert.deepEqual(idsBetween(visible, "c", "c"), ["c"]);
  // Si el punto de partida ya no está a la vista (cambió el filtro), solo se marca el tocado.
  assert.deepEqual(idsBetween(visible, "z", "d"), ["d"]);
});

test("eliminar, mover y agotar no tocan la lista original ni los productos que no cambian", () => {
  const products = [own, sample, mixed];
  const ids = new Set(["p041", "p005"]);

  assert.deepEqual(withoutProducts(products, ids).map((product) => product.id), ["p001"]);
  assert.equal(products.length, 3, "la lista original sigue entera: sirve para deshacer");

  const moved = movedToCategory(products, ids, "shampoo");
  assert.deepEqual(moved.map((product) => product.category), ["shampoo", sample.category, "shampoo"]);
  assert.equal(moved[0], own, "el que ya estaba en esa categoría es el mismo objeto");
  assert.equal(moved[1], sample);
  assert.notEqual(moved[2], mixed);
  assert.equal(mixed.category === "shampoo", false);
  assert.equal(changedCount(products, moved), 1);

  const empty = soldOut(products, ids);
  assert.deepEqual(empty.map((product) => product.stock), [0, sample.stock, 0]);
  assert.equal(own.stock, 7);
  assert.equal(changedCount(products, empty), 2);
  assert.equal(changedCount(products, soldOut(empty, ids)), 2);
  assert.equal(changedCount(empty, soldOut(empty, ids)), 0, "agotar lo ya agotado no cambia nada");
});
