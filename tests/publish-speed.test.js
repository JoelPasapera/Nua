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

/**
 * @param {Record<string, unknown>} [changes]
 * @returns {any}
 */
function product(changes = {}) {
  return { id: "p001", name: "Jabón", price: 1290, stock: 5, images: ["assets/productos/jabon/a.webp"], ...changes };
}

test("la huella de la tarjeta cambia solo si cambia lo que se dibuja", async () => {
  const base = await shortHash(cardContent(product(), "sha-1"));
  assert.match(base, /^[0-9a-f]{10}$/);
  assert.equal(await shortHash(cardContent(product({ description: "otra", tags: ["x"] }), "sha-1")), base, "la descripción no sale en la tarjeta");
  for (const changed of [{ name: "Jabón de café" }, { price: 1190 }, { compareAt: 1590 }, { saleEndsAt: "2026-12-31" }, { stock: 0 }]) {
    assert.notEqual(await shortHash(cardContent(product(changed), "sha-1")), base, JSON.stringify(changed));
  }
  assert.notEqual(await shortHash(cardContent(product(), "sha-2")), base, "foto reemplazada");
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

test("color liso del borde: blanco de estudio sí, transparente o variado no", async () => {
  const { solidBorderColor } = await import("../js/lib/border-color.js");
  /**
   * Imagen de prueba: borde de un color, centro de otro.
   * @param {(x: number, y: number) => number[]} pixel
   */
  const image = (pixel) => {
    const size = 8;
    const data = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        data.set(pixel(x, y), (y * size + x) * 4);
      }
    }
    return data;
  };
  const isBorder = (/** @type {number} */ x, /** @type {number} */ y) => x === 0 || y === 0 || x === 7 || y === 7;
  // Blanco con un poco de ruido de JPEG y un producto azul al centro.
  const white = image((x, y) => (isBorder(x, y) ? [250 + ((x + y) % 5), 252, 249, 255] : [20, 60, 200, 255]));
  assert.match(/** @type {string} */ (solidBorderColor(white, 8, 8)), /^#f[a-f0-9]{5}$/);
  const transparent = image((x, y) => (isBorder(x, y) ? [0, 0, 0, 0] : [20, 60, 200, 255]));
  assert.equal(solidBorderColor(transparent, 8, 8), null);
  const scene = image((x) => [x * 30, 100, 255 - x * 30, 255]);
  assert.equal(solidBorderColor(scene, 8, 8), null);
});
