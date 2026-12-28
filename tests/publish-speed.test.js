// @ts-check

/**
 * @file Pruebas de la publicación rápida: tareas en paralelo con límite y
 * tarjetas para compartir que se reutilizan si no cambiaron.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { mapWithConcurrency } from "../js/lib/task-pool.js";
import { buildShareCards, cardContent, shareCardPath, shortHash } from "../js/admin/media/share-cards.js";

test("mapWithConcurrency respeta el límite y el orden", async () => {
  let running = 0;
  let peak = 0;
  /** @type {number[]} */
  const progress = [];
  const results = await mapWithConcurrency([30, 10, 20, 5, 15, 1], 3, async (ms, index) => {
    running += 1;
    peak = Math.max(peak, running);
    await new Promise((resolve) => setTimeout(resolve, ms));
    running -= 1;
    return index * 2;
  }, (done) => progress.push(done));
  assert.deepEqual(results, [0, 2, 4, 6, 8, 10]);
  assert.equal(peak, 3);
  assert.deepEqual(progress, [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(await mapWithConcurrency([], 4, async () => 1), []);
  await assert.rejects(mapWithConcurrency([1, 2], 2, async (n) => {
    if (n === 2) {
      throw new Error("falla");
    }
    return n;
  }), /falla/);
});

test("mapWithConcurrency deja de empezar tareas cuando una falla", async () => {
  /** @type {number[]} */
  const started = [];
  const items = Array.from({ length: 20 }, (_, index) => index);
  await assert.rejects(mapWithConcurrency(items, 2, async (index) => {
    started.push(index);
    await new Promise((resolve) => setTimeout(resolve, 5));
    if (index === 1) {
      throw new Error("sin permiso");
    }
    return index;
  }), /sin permiso/);
  // Se da tiempo a que las tareas en marcha terminen: ninguna debe tomar otro elemento.
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.ok(started.length <= 3, `se empezaron ${started.length} tareas de 20`);
});

/**
 * @param {Record<string, unknown>} [changes]
 * @returns {any}
 */
function product(changes = {}) {
  return { id: "p001", name: "Jabón", price: 1290, stock: 5, images: ["assets/productos/jabon/a.webp"], variants: [{ id: "unica", label: "Única" }], ...changes };
}

test("la huella de la tarjeta cambia solo si cambia lo que se dibuja", async () => {
  const base = await shortHash(cardContent(product(), "sha-1"));
  assert.match(base, /^[0-9a-f]{10}$/);
  assert.equal(await shortHash(cardContent(product({ description: "otra", tags: ["x"] }), "sha-1")), base, "la descripción no sale en la tarjeta");
  for (const changed of [{ name: "Jabón de café" }, { price: 1190 }, { compareAt: 1590 }, { saleEndsAt: "2026-12-31" }, { stock: 0 }]) {
    assert.notEqual(await shortHash(cardContent(product(changed), "sha-1")), base, JSON.stringify(changed));
  }
  assert.notEqual(await shortHash(cardContent(product(), "sha-2")), base, "foto reemplazada");

  // Un espacio de sobra al escribir el nombre no cambia el dibujo ni la huella (el catálogo lo guarda limpio).
  assert.equal(await shortHash(cardContent(product({ name: " Jabón  " }), "sha-1")), base, "espacios en los extremos del nombre");

  // La huella de un producto corriente tiene la forma de siempre (ocho datos): las tarjetas
  // ya publicadas no se vuelven a subir por haber añadido precios por variante.
  const plain = JSON.parse(cardContent(product(), "sha-1"));
  assert.deepEqual(plain.slice(1), ["Jabón", 1290, null, null, false, "assets/productos/jabon/a.webp", "sha-1"]);
  // Con variantes de precio distinto se dibuja «Desde» y el más bajo: la tarjeta cambia.
  const ranged = product({ variants: [{ id: "g", label: "375 ml" }, { id: "c", label: "180 ml", price: 900 }] });
  assert.deepEqual(JSON.parse(cardContent(ranged, "sha-1")).slice(1), ["Jabón", 900, null, null, false, "assets/productos/jabon/a.webp", "sha-1", "desde"]);
  // Todas las variantes agotadas: la tarjeta dice «Agotado» aunque quede stock.
  const allOut = product({ variants: [{ id: "a", label: "A", soldOut: true }, { id: "b", label: "B", soldOut: true }] });
  assert.equal(JSON.parse(cardContent(allOut, "sha-1"))[5], true);
  assert.equal(shareCardPath(product(), base), `assets/productos/jabon/compartir-p001-${base}.jpg`);
});

test("las tarjetas que ya están en el repositorio no se vuelven a dibujar", async () => {
  const items = [product(), product({ id: "p002", name: "Toalla", images: ["assets/productos/toalla/b.webp"] }), product({ id: "p003", images: [] })];
  /** @type {Map<string, string>} */
  const published = new Map([["assets/productos/jabon/a.webp", "sha-a"], ["assets/productos/toalla/b.webp", "sha-b"]]);
  for (const item of items.slice(0, 2)) {
    const photo = item.images[0];
    published.set(shareCardPath(item, await shortHash(cardContent(item, /** @type {string} */ (published.get(photo))))), "card");
  }
  // Sin DOM: si intentara dibujar alguna, fallaría y no habría ruta.
  const cards = await buildShareCards(items, published);
  assert.equal(cards.reused, 2);
  assert.equal(cards.files.length, 0);
  assert.equal(cards.paths.size, 2);
  assert.match(/** @type {string} */ (cards.paths.get("p002")), /compartir-p002-[0-9a-f]{10}\.jpg$/);
});
