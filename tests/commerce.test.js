/**
 * @file Pruebas de «Mi lista»: operaciones, resumen y texto para compartir.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { addToCart, countItems, lineKey, maxQtyForLine, normalizeCart, removeLine, resolveCart, setLineQty } from "../js/domain/cart.js";
import { createStore } from "../js/core/store.js";
import { createActions } from "../js/state/actions.js";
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

test("el stock es del producto: se reparte entre sus variantes", () => {
  const soap = makeProduct({ id: "jabon", stock: 5, variantName: "Aroma", variants: [{ id: "coco", label: "Coco" }, { id: "lavanda", label: "Lavanda" }] });
  let cart = addToCart([], soap, "coco", 3);
  assert.equal(maxQtyForLine(cart, soap, "lavanda"), 2, "quedan 2 para el otro aroma");
  cart = addToCart(cart, soap, "lavanda", 4);
  assert.deepEqual(cart.map((line) => line.qty), [3, 2]);
  // Ya no cabe ninguna más, en ninguna variante.
  assert.equal(countItems(addToCart(cart, soap, "coco", 1)), 5);
  assert.equal(countItems(addToCart(cart, soap, "lavanda", 1)), 5);
  // Al subir la cantidad de una línea tampoco se pasa del stock total.
  assert.equal(maxQtyForLine(cart, soap, "coco"), 3);
});

test("normalizeCart une repetidos, quita lo que no existe y recorta al stock", () => {
  const soap = makeProduct({ id: "jabon", stock: 5, variantName: "Aroma", variants: [{ id: "coco", label: "Coco" }, { id: "lavanda", label: "Lavanda" }] });
  const repo = createCatalogRepository([soap, makeProduct({ id: "agotado", stock: 0 })], CATEGORIES);
  const clean = normalizeCart([
    { productId: "jabon", variantId: "coco", qty: 2 },
    { productId: "fantasma", variantId: "x", qty: 1 },
    { productId: "jabon", variantId: "ya-no-existe", qty: 1 },
    { productId: "agotado", variantId: "unica", qty: 1 },
    { productId: "jabon", variantId: "lavanda", qty: 9 },
  ], repo);
  // La variante desaparecida cae en la primera (coco) y se une a su línea; lavanda recibe lo que queda.
  assert.deepEqual(clean, [
    { productId: "jabon", variantId: "coco", qty: 3 },
    { productId: "jabon", variantId: "lavanda", qty: 2 },
  ]);
});

test("acciones: añadir dice cuántas entraron y «Deshacer» no duplica ni pierde líneas", () => {
  const soap = makeProduct({ id: "jabon", stock: 4 });
  const comb = makeProduct({ id: "peine", stock: 9 });
  const repo = createCatalogRepository([soap, comb], CATEGORIES);
  const store = createStore(/** @type {any} */ ({ cart: [] }));
  const actions = createActions(store, repo);

  assert.equal(actions.addToCart(soap, "unica", 3), 3);
  assert.equal(actions.addToCart(soap, "unica", 3), 1, "solo cabía una más");
  assert.equal(actions.addToCart(soap, "unica", 1), 0);

  // Se quita la línea, se vuelve a añadir el producto y luego se pulsa «Deshacer».
  const removed = store.getState().cart[0];
  actions.removeLine(lineKey("jabon", "unica"));
  actions.addToCart(soap, "unica", 2);
  actions.restoreLine(removed, 0);
  assert.deepEqual(store.getState().cart, [{ productId: "jabon", variantId: "unica", qty: 4 }], "una sola línea, sin pasar del stock");

  // Se vacía la lista, se añade otra cosa y se deshace: vuelve lo anterior y se conserva lo nuevo.
  const before = store.getState().cart;
  actions.clearCart();
  actions.addToCart(comb, "unica", 1);
  actions.restoreCart(before);
  assert.deepEqual(store.getState().cart.map((line) => line.productId), ["jabon", "peine"]);
});

test("un producto agotado no entra al carrito", () => {
  assert.deepEqual(addToCart([], product("microondas"), "unica", 1), []);
});

test("cantidad 0 elimina la línea; removeLine también", () => {
  const cart = addToCart([], product("olla"), "unica", 2);
  const key = lineKey("olla", "unica");
  assert.deepEqual(setLineQty(cart, key, 0, 10), []);
  assert.deepEqual(removeLine(cart, key), []);
  // Sin cupo (máximo 0), la línea también se quita: nunca queda una línea con 0 unidades.
  assert.deepEqual(setLineQty(cart, key, 3, 0), []);
  assert.deepEqual(setLineQty(cart, key, 5, 3), [{ productId: "olla", variantId: "unica", qty: 3 }]);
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

/* ---------------------------- WhatsApp y Yape ---------------------------- */

test("formatListText añade la nota de pago con Yape", () => {
  const text = formatListText(list, "Núa", new Date(2026, 10, 28), { method: "Yape", payerName: "  María Quispe " });
  assert.match(text, /Pago: yapeé S\/\s?379\.70 a nombre de María Quispe\./);
  assert.match(text, /Te envío la captura del pago\.$/);
  const anonymous = formatListText(list, "Núa", new Date(2026, 10, 28), { method: "Yape", payerName: "" });
  assert.match(anonymous, /Pago: yapeé S\/\s?379\.70\.\n/);
});

test("buildWhatsAppUrl codifica el mensaje y limpia el número", async () => {
  const { buildWhatsAppUrl } = await import("../js/domain/whatsapp.js");
  const url = buildWhatsAppUrl("+51 916 669 004", "Hola\n• 2 × Jabón: S/ 29.00 & más");
  assert.ok(url.startsWith("https://wa.me/51916669004?text="));
  assert.equal(decodeURIComponent(url.split("?text=")[1]), "Hola\n• 2 × Jabón: S/ 29.00 & más");
});

test("store-settings normaliza, valida y tolera archivos incompletos", async () => {
  const settings = await import("../js/data/store-settings.js");
  assert.equal(settings.normalizeWhatsApp("916 669 004"), "51916669004");
  assert.equal(settings.normalizeWhatsApp("+51 916-669-004"), "51916669004");
  assert.equal(settings.normalizeYapeNumber("+51 916 669 004"), "916669004");
  assert.equal(settings.formatPhone("916669004"), "916 669 004");

  assert.deepEqual(settings.parseSettings(null), settings.DEFAULT_SETTINGS);
  const parsed = settings.parseSettings({ whatsapp: "999888777", yape: { number: "999888777", holder: " Ana ", qr: "assets/img/q.webp" } });
  assert.deepEqual(parsed, { whatsapp: "51999888777", yape: { number: "999888777", holder: "Ana", qr: "assets/img/q.webp" }, pagos: { mercadoPago: false }, legal: { businessName: "", ruc: "", address: "", email: "" }, quote: { validityDays: 7, terms: "" } });

  assert.deepEqual(settings.validateSettings(settings.parseSettings(null)), []);
  const emptyLegal = { businessName: "", ruc: "", address: "", email: "" };
  const bad = settings.validateSettings({ whatsapp: "123", yape: { number: "12345", holder: " ", qr: null }, pagos: { mercadoPago: false }, legal: { ...emptyLegal, ruc: "123", email: "x" }, quote: { validityDays: 0, terms: "" } });
  assert.equal(bad.length, 6);
  assert.deepEqual(settings.parseSettings({ quote: { validityDays: 90, terms: " Precios incluyen IGV.\r\n" } }).quote, { validityDays: 60, terms: "Precios incluyen IGV." });
  const legal = settings.parseSettings({ legal: { businessName: "  Joel   Pasapera ", ruc: "10-1234567-89", address: "Lima", email: "A@B.PE" } }).legal;
  assert.deepEqual(legal, { businessName: "Joel Pasapera", ruc: "10123456789", address: "Lima", email: "a@b.pe" });
  assert.deepEqual(settings.missingLegalData(emptyLegal), ["razón social", "RUC", "dirección", "correo para reclamos"]);
  assert.deepEqual(settings.missingLegalData(legal), []);
  assert.deepEqual(settings.parseSettings(JSON.parse(settings.serializeSettings(parsed))), parsed);
});
