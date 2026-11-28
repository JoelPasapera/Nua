/**
 * @file Pruebas de «Mi lista»: operaciones, resumen y texto para compartir.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { addToCart, countItems, lineKey, removeLine, resolveCart, setLineQty } from "../js/domain/cart.js";
import { formatListDate, formatListText, summarizeList } from "../js/domain/order-list.js";
import { createCatalogRepository } from "../js/domain/catalog-repository.js";
import { MAX_QTY_PER_LINE } from "../js/data/commerce-rules.js";
import { CATEGORIES, PRODUCTS, makeProduct } from "./fixtures.js";

const repository = createCatalogRepository(PRODUCTS, CATEGORIES);

/** @param {string} id */
function product(id) {
  const found = repository.byId.get(id);
  assert.ok(found !== undefined, `falta ${id}`);
  return found;
}

/* ---------------------------- Carrito ---------------------------- */

test("añadir el mismo producto y variante suma en la misma línea", () => {
  let cart = addToCart([], product("sarten"), "unica", 1);
  cart = addToCart(cart, product("sarten"), "unica", 2);
  assert.equal(cart.length, 1);
  assert.equal(countItems(cart), 3);
});

test("otra talla es otra línea", () => {
  let cart = addToCart([], product("vestido"), "s", 1);
  cart = addToCart(cart, product("vestido"), "m", 1);
  assert.equal(cart.length, 2);
});

test("la cantidad nunca supera el stock ni el máximo por línea", () => {
  const scarce = makeProduct({ id: "escaso", stock: 3 });
  assert.equal(addToCart([], scarce, "unica", 10)[0].qty, 3);

  const plenty = makeProduct({ id: "mucho", stock: 500 });
  assert.equal(addToCart([], plenty, "unica", 999)[0].qty, MAX_QTY_PER_LINE);
});

test("un producto agotado no entra al carrito", () => {
  assert.deepEqual(addToCart([], product("microondas"), "unica", 1), []);
});

test("cantidad 0 elimina la línea; removeLine también", () => {
  const cart = addToCart([], product("olla"), "unica", 2);
  const key = lineKey("olla", "unica");
  assert.deepEqual(setLineQty(cart, key, 0, 10), []);
  assert.deepEqual(removeLine(cart, key), []);
});

test("las operaciones no modifican el carrito original (inmutabilidad)", () => {
  const cart = Object.freeze(addToCart([], product("olla"), "unica", 1));
  addToCart(cart, product("olla"), "unica", 1);
  assert.equal(cart[0].qty, 1);
});

test("resolveCart descarta productos que ya no existen", () => {
  const lines = resolveCart([{ productId: "fantasma", variantId: "x", qty: 1 }, { productId: "olla", variantId: "unica", qty: 2 }], repository);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].lineTotal, 23980);
});

/* ---------------------------- Resumen y texto ---------------------------- */

const list = resolveCart([
  { productId: "olla", variantId: "unica", qty: 2 },
  { productId: "vestido", variantId: "m", qty: 1 },
], repository);

test("summarizeList suma unidades y total", () => {
  assert.deepEqual(summarizeList(list), { itemCount: 3, total: 11990 * 2 + 13990 });
  assert.deepEqual(summarizeList([]), { itemCount: 0, total: 0 });
});

test("formatListText arma un mensaje legible para WhatsApp", () => {
  const text = formatListText(list, "Núa", new Date(2026, 10, 28));
  const lines = text.split("\n");
  assert.equal(lines[0], "Hola, quiero hacer este pedido en Núa:");
  assert.match(text, /• 2 × Olla de acero: S\/\s?239\.80/);
  assert.match(text, /• 1 × Vestido de lino \(talla M\): S\/\s?139\.90/);
  assert.match(text, /Total: S\/\s?379\.70 \(3 unidades\)/);
  assert.equal(lines[lines.length - 1], "Lista del 28 de noviembre de 2026");
});

test("formatListDate escribe la fecha completa", () => {
  assert.equal(formatListDate(new Date(2026, 0, 5)), "5 de enero de 2026");
});
