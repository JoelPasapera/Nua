/**
 * @file Pruebas del carrito, los precios, el checkout, las fechas de entrega y
 * las sugerencias.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { addToCart, countItems, lineKey, removeLine, resolveCart, setLineQty } from "../js/domain/cart.js";
import { summarize } from "../js/domain/pricing.js";
import { createOrderId, validateCheckout } from "../js/domain/checkout.js";
import { addBusinessDays, deliveryRange } from "../js/domain/delivery.js";
import { suggestForFreeShipping } from "../js/domain/recommendations.js";
import { createCatalogRepository } from "../js/domain/catalog-repository.js";
import { FREE_SHIPPING_THRESHOLD, MAX_QTY_PER_LINE } from "../js/data/commerce-rules.js";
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

/* ---------------------------- Precios ---------------------------- */

const lines = resolveCart([{ productId: "olla", variantId: "unica", qty: 1 }], repository); // S/ 119.90

test("sin cupón: subtotal + envío a Lima por debajo del umbral", () => {
  const cheap = resolveCart([{ productId: "labial", variantId: "unica", qty: 1 }], repository); // S/ 34.90
  const summary = summarize(cheap, null, "lima");
  assert.equal(summary.subtotal, 3490);
  assert.equal(summary.shipping, 1000);
  assert.equal(summary.total, 4490);
  assert.equal(summary.freeShippingRemaining, FREE_SHIPPING_THRESHOLD - 3490);
});

test("cupón de porcentaje redondea al céntimo", () => {
  const summary = summarize(lines, "nua10", "lima");
  assert.equal(summary.discount, 1199);
  assert.equal(summary.coupon?.valid, true);
});

test("cupón con mínimo no alcanzado se rechaza con el monto que falta", () => {
  const cheap = resolveCart([{ productId: "labial", variantId: "unica", qty: 1 }], repository);
  const summary = summarize(cheap, "BIENVENIDA15", "lima");
  assert.equal(summary.discount, 0);
  assert.equal(summary.coupon?.valid, false);
  assert.match(summary.coupon?.message ?? "", /Te faltan/);
});

test("el envío es gratis desde el umbral o con el cupón de envío", () => {
  const big = resolveCart([{ productId: "licuadora", variantId: "unica", qty: 1 }], repository);
  assert.equal(summarize(big, null, "provincias").shipping, 0);
  assert.equal(summarize(lines, "ENVIOGRATIS", "provincias").shipping, 0);
});

test("un carrito vacío no cobra envío", () => {
  assert.equal(summarize([], null, "lima").total, 0);
});

/* ---------------------------- Checkout ---------------------------- */

/** @type {import("../js/types.js").CheckoutData} */
const validData = {
  fullName: "Ana Quispe",
  email: "ana@correo.pe",
  phone: "987 654 321",
  zone: "lima",
  district: "Surco",
  address: "Av. Primavera 120",
  reference: "",
  payment: "yape",
  notes: "",
  acceptTerms: true,
};

test("datos válidos no dan errores", () => {
  assert.deepEqual(validateCheckout(validData), {});
});

test("cada campo inválido tiene su mensaje", () => {
  const errors = validateCheckout({ ...validData, fullName: "Ana", email: "ana@", phone: "123", acceptTerms: false });
  assert.deepEqual(Object.keys(errors).sort(), ["acceptTerms", "email", "fullName", "phone"]);
});

test("contra entrega no se permite en provincias", () => {
  const errors = validateCheckout({ ...validData, zone: "provincias", payment: "contraentrega" });
  assert.ok(errors.payment !== undefined);
});

test("el número de pedido tiene formato NU-AAMMDD-XXXX sin caracteres ambiguos", () => {
  const id = createOrderId(new Date(2026, 10, 22));
  assert.match(id, /^NU-261122-[A-HJ-NP-Z2-9]{4}$/);
});

/* ---------------------------- Entregas ---------------------------- */

test("addBusinessDays salta los domingos", () => {
  // Sábado 21 de noviembre de 2026 + 1 día hábil = lunes 23.
  const result = addBusinessDays(new Date(2026, 10, 21), 1);
  assert.equal(result.getDate(), 23);
});

test("un pedido después de la hora de corte sale un día más tarde", () => {
  const morning = deliveryRange("lima", new Date(2026, 10, 23, 9));
  const evening = deliveryRange("lima", new Date(2026, 10, 23, 18));
  assert.equal(morning.from.getDate(), 24);
  assert.equal(evening.from.getDate(), 25);
});

/* ---------------------------- Sugerencias ---------------------------- */

test("las sugerencias cubren primero lo que falta con el menor empujón", () => {
  const suggestions = suggestForFreeShipping({
    products: PRODUCTS,
    cartProductIds: new Set(["olla"]),
    remaining: 3000,
    cartDepartments: new Set(["hogar"]),
    departmentOf: repository.departmentOf,
    limit: 3,
  });
  const ids = suggestions.map((item) => item.id);
  // Mismo departamento primero, el más barato que cubre: sartén (69.90) antes que licuadora.
  assert.deepEqual(ids.slice(0, 2), ["sarten", "licuadora"]);
  // Nunca lo agotado, lo que ya está en el carrito ni lo que pide talla.
  assert.ok(!ids.includes("microondas") && !ids.includes("olla") && !ids.includes("vestido"));
});

test("sin monto pendiente no hay sugerencias", () => {
  const suggestions = suggestForFreeShipping({
    products: PRODUCTS,
    cartProductIds: new Set(),
    remaining: 0,
    cartDepartments: new Set(),
    departmentOf: repository.departmentOf,
    limit: 3,
  });
  assert.deepEqual(suggestions, []);
});

test("formatDeliveryRange escribe fechas legibles en español", async () => {
  const { formatDeliveryRange } = await import("../js/domain/delivery.js");
  const sameMonth = formatDeliveryRange({ from: new Date(2026, 10, 24), to: new Date(2026, 10, 25) });
  assert.equal(sameMonth, "entre el martes 24 y el miércoles 25 de noviembre");
  const crossMonth = formatDeliveryRange({ from: new Date(2026, 10, 30), to: new Date(2026, 11, 2) });
  assert.equal(crossMonth, "entre el lunes 30 de noviembre y el miércoles 2 de diciembre");
});
