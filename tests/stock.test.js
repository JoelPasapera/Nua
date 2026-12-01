// @ts-check

/**
 * @file Pruebas del stock que se descuenta solo con los pedidos
 * (js/admin/stock/): cada pedido pagado o entregado resta sus unidades una
 * sola vez, y si se cancela se devuelve exactamente lo que se le restó.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { createAdminState } from "../js/admin/admin-state.js";
import { stockLedgerFile } from "../js/admin/stock/stock-file.js";
import {
  EMPTY_LEDGER,
  STOCK_LEDGER_PATH,
  describeStockMoves,
  hasAppliedOrders,
  orderKey,
  parseLedger,
  reconcileStock,
  serializeLedger,
} from "../js/admin/stock/stock-ledger.js";
import { unitsByProduct } from "../js/domain/order-items.js";
import { ordersWithStockTaken, stockIsAutomatic, syncStockWithOrders } from "../js/admin/stock/stock-sync.js";
import { DEFAULT_SETTINGS, parseSettings } from "../js/data/store-settings.js";
import { makeProduct } from "./fixtures.js";

/** @typedef {import("../js/admin/stock/stock-ledger.js").OrderForStock} OrderForStock */
/** @typedef {import("../js/domain/order-status.js").OrderStatus} OrderStatus */

const SINCE = "2026-12-01T00:00:00.000Z";
const NOW = new Date("2026-12-05T15:00:00.000Z");

/** Catálogo mínimo: 10 jabones, 3 toallas. */
const PRODUCTS = [
  makeProduct({ id: "p001", name: "Jabón de lavanda", stock: 10 }),
  makeProduct({ id: "p002", name: "Toalla de mano", stock: 3 }),
];

/**
 * Un pedido para cuadrar el stock.
 * @param {string} reference
 * @param {OrderStatus} status
 * @param {Array<[string, number]>} lines  [id de la línea ("p001:lavanda"), unidades]
 * @param {string} [createdAt]
 * @returns {OrderForStock}
 */
function order(reference, status, lines, createdAt = "2026-12-02T10:00:00.000Z") {
  return {
    key: `clave-${reference}`,
    reference,
    createdAt,
    status,
    items: lines.map(([id, quantity]) => ({ id, title: `Producto ${id}`, quantity })),
  };
}

/**
 * Stock de cada producto, por id.
 * @param {readonly import("../js/types.js").Product[]} products
 * @returns {Record<string, number>}
 */
function stockOf(products) {
  return Object.fromEntries(products.map((product) => [product.id, product.stock]));
}

test("un pedido pagado o entregado descuenta sus unidades una sola vez", () => {
  const orders = [
    order("NUA-A", "pagado", [["p001:lavanda", 2], ["p001:avena", 1], ["p002:unica", 1]]),
    order("NUA-B", "nuevo", [["p001:lavanda", 5]]),
    order("NUA-C", "esperando_pago", [["p002:unica", 2]]),
  ];
  const first = reconcileStock(PRODUCTS, EMPTY_LEDGER, orders, { since: SINCE, now: NOW });
  // Las dos variantes del jabón se suman: el stock es del producto.
  assert.deepEqual(stockOf(first.products), { p001: 7, p002: 2 });
  assert.deepEqual(first.ledger.applied["clave-NUA-A"], { at: NOW.toISOString(), items: [["p001", 3], ["p002", 1]] });
  assert.deepEqual(Object.keys(first.ledger.applied), ["clave-NUA-A"], "los que aún no se pagan no cuentan");
  assert.deepEqual(first.moves, [{
    reference: "NUA-A",
    kind: "deducted",
    lines: [{ name: "Jabón de lavanda", units: 3, missing: 0 }, { name: "Toalla de mano", units: 1, missing: 0 }],
  }]);
  // El catálogo original no se toca: el estado del panel es inmutable.
  assert.deepEqual(stockOf(PRODUCTS), { p001: 10, p002: 3 });

  // Repetirlo no cambia nada: ni otro descuento ni objetos nuevos (el panel no queda «con cambios»).
  const second = reconcileStock(first.products, first.ledger, orders, { since: SINCE, now: NOW });
  assert.equal(second.products, first.products);
  assert.equal(second.ledger, first.ledger);
  assert.deepEqual(second.moves, []);

  // Pasar de pagado a entregado tampoco descuenta otra vez.
  const delivered = reconcileStock(first.products, first.ledger, [order("NUA-A", "entregado", [["p001:lavanda", 2], ["p001:avena", 1], ["p002:unica", 1]])], { since: SINCE, now: NOW });
  assert.equal(delivered.products, first.products);
  assert.deepEqual(delivered.moves, []);
});

test("si el pedido se cancela o se reabre, se devuelve exactamente lo que se le descontó", () => {
  const lines = /** @type {Array<[string, number]>} */ ([["p001:lavanda", 4], ["p002:unica", 2]]);
  const paid = reconcileStock(PRODUCTS, EMPTY_LEDGER, [order("NUA-A", "pagado", lines)], { since: SINCE, now: NOW });
  assert.deepEqual(stockOf(paid.products), { p001: 6, p002: 1 });

  const cancelled = reconcileStock(paid.products, paid.ledger, [order("NUA-A", "cancelado", lines)], { since: SINCE, now: NOW });
  assert.deepEqual(stockOf(cancelled.products), { p001: 10, p002: 3 });
  assert.equal(hasAppliedOrders(cancelled.ledger), false);
  assert.equal(cancelled.moves[0].kind, "returned");

  // Reabierto y vuelto a pagar: se descuenta de nuevo, una vez.
  const reopened = reconcileStock(cancelled.products, cancelled.ledger, [order("NUA-A", "nuevo", lines)], { since: SINCE, now: NOW });
  assert.equal(reopened.products, cancelled.products);
  const paidAgain = reconcileStock(reopened.products, reopened.ledger, [order("NUA-A", "pagado", lines)], { since: SINCE, now: NOW });
  assert.deepEqual(stockOf(paidAgain.products), { p001: 6, p002: 1 });

  // «Revisar» (un pago que no cuadra) no mueve nada en ningún sentido: decide el dueño.
  const review = reconcileStock(paid.products, paid.ledger, [order("NUA-A", "revisar", lines)], { since: SINCE, now: NOW });
  assert.equal(review.products, paid.products);
  assert.equal(review.ledger, paid.ledger);
  const neverPaid = reconcileStock(PRODUCTS, EMPTY_LEDGER, [order("NUA-Z", "revisar", lines)], { since: SINCE, now: NOW });
  assert.equal(neverPaid.products, PRODUCTS);
});

test("los pedidos anteriores a la activación no se descuentan, y el stock nunca queda negativo", () => {
  const before = order("NUA-VIEJO", "entregado", [["p001:lavanda", 9]], "2026-11-20T10:00:00.000Z");
  const untouched = reconcileStock(PRODUCTS, EMPTY_LEDGER, [before], { since: SINCE, now: NOW });
  assert.equal(untouched.products, PRODUCTS);
  assert.equal(untouched.ledger, EMPTY_LEDGER);

  // Dos pedidos piden más toallas de las que hay: se las lleva el que pidió antes, y se avisa de lo que faltó.
  const early = order("NUA-1", "pagado", [["p002:unica", 2]], "2026-12-02T09:00:00.000Z");
  const late = order("NUA-2", "pagado", [["p002:unica", 2]], "2026-12-02T11:00:00.000Z");
  const short = reconcileStock(PRODUCTS, EMPTY_LEDGER, [late, early], { since: SINCE, now: NOW });
  assert.deepEqual(stockOf(short.products), { p001: 10, p002: 0 });
  assert.deepEqual(short.ledger.applied["clave-NUA-1"].items, [["p002", 2]]);
  assert.deepEqual(short.ledger.applied["clave-NUA-2"].items, [["p002", 1]]);
  assert.deepEqual(short.moves[1].lines, [{ name: "Toalla de mano", units: 1, missing: 1 }]);
  assert.match(describeStockMoves(short.moves), /^Stock descontado: 3 unidades \(NUA-1, NUA-2\)\. No había stock suficiente de «Toalla de mano»: revisa su cantidad\.$/);
  // Al cancelar el segundo se devuelve solo la unidad que sí se le descontó.
  const back = reconcileStock(short.products, short.ledger, [early, { ...late, status: "cancelado" }], { since: SINCE, now: NOW });
  assert.deepEqual(stockOf(back.products), { p001: 10, p002: 1 });
  assert.equal(describeStockMoves(back.moves), "Stock devuelto: 1 unidad (NUA-2).");

  // Un producto que ya no está en el catálogo no rompe nada: el pedido queda anotado sin unidades.
  const gone = reconcileStock(PRODUCTS, EMPTY_LEDGER, [order("NUA-3", "pagado", [["p999:unica", 1], ["p001:lavanda", 1]])], { since: SINCE, now: NOW });
  assert.deepEqual(stockOf(gone.products), { p001: 9, p002: 3 });
  assert.deepEqual(gone.ledger.applied["clave-NUA-3"].items, [["p001", 1]]);
  assert.equal(describeStockMoves([]), "");
});

test("la cuenta se guarda, se vuelve a leer y olvida los pedidos muy antiguos que ya no se listan", () => {
  const paid = reconcileStock(PRODUCTS, EMPTY_LEDGER, [order("NUA-A", "pagado", [["p001:lavanda", 2]])], { since: SINCE, now: NOW });
  const text = serializeLedger(paid.ledger);
  assert.deepEqual(parseLedger(JSON.parse(text)), paid.ledger);
  // El archivo es público: de cada pedido guarda solo cuándo y cuántas unidades, bajo su huella (ni código ni cliente).
  assert.deepEqual(Object.keys(JSON.parse(text)), ["applied"]);
  assert.deepEqual(Object.keys(JSON.parse(text).applied["clave-NUA-A"]), ["at", "items"]);

  // Lo que esté mal formado se descarta sin romper el panel.
  assert.deepEqual(parseLedger(null), { applied: {} });
  assert.deepEqual(parseLedger({ applied: "x" }), { applied: {} });
  assert.deepEqual(parseLedger({ applied: { a: { at: "2026-12-01T00:00:00.000Z", items: [["p001", 2], ["p002", -1], "x", ["p003", 1.5]] }, b: { items: [] }, c: 7 } }), {
    applied: { a: { at: "2026-12-01T00:00:00.000Z", items: [["p001", 2]] } },
  });

  // Un pedido que el servidor ya no lista: se conserva medio año y luego se olvida.
  const months = (/** @type {number} */ count) => new Date(NOW.getTime() + count * 30 * 24 * 60 * 60 * 1000);
  const kept = reconcileStock(paid.products, paid.ledger, [], { since: SINCE, now: months(3) });
  assert.equal(kept.ledger, paid.ledger);
  const forgotten = reconcileStock(paid.products, paid.ledger, [], { since: SINCE, now: months(7) });
  assert.equal(hasAppliedOrders(forgotten.ledger), false);
  assert.equal(forgotten.products, paid.products, "olvidar un pedido antiguo no mueve el stock");
  // Mientras el servidor lo siga listando no se olvida, por viejo que sea: aún se podría cancelar.
  const listed = reconcileStock(paid.products, paid.ledger, [order("NUA-A", "entregado", [["p001:lavanda", 2]])], { since: SINCE, now: months(7) });
  assert.equal(listed.ledger, paid.ledger);

  assert.deepEqual([...unitsByProduct([{ id: "p001:lavanda", quantity: 2 }, { id: "p001:avena", quantity: 3 }, { id: "p002", quantity: 1 }])], [["p001", 5], ["p002", 1]]);
});

test("la huella de un pedido es estable y no deja ver su código", async () => {
  const key = await orderKey("NUA-7K2M");
  assert.match(key, /^[0-9a-f]{16}$/);
  assert.equal(key, await orderKey("NUA-7K2M"));
  assert.notEqual(key, await orderKey("NUA-7K2N"));
  assert.equal(key.toUpperCase().includes("7K2M"), false);
});

test("el panel cuadra el stock solo si el dueño lo activó, y el cambio queda pendiente de publicar", async () => {
  const catalog = { categories: [{ id: "cocina", name: "Cocina" }], products: structuredClone(PRODUCTS) };
  /** @param {string} reference @param {OrderStatus} status */
  const serverOrder = (reference, status) => ({
    reference,
    createdAt: "2026-12-02T10:00:00.000Z",
    updatedAt: "2026-12-02T10:00:00.000Z",
    channel: /** @type {const} */ ("whatsapp"),
    status,
    items: [{ id: "p001:unica", title: "Jabón de lavanda", quantity: 2, unitCents: 1000 }],
    totalCents: 2000,
    payerName: "",
    payment: null,
    problem: null,
  });

  // Apagado (como viene de fábrica): no se toca nada.
  const off = createAdminState(catalog, structuredClone(DEFAULT_SETTINGS));
  assert.equal(stockIsAutomatic(off), false);
  assert.deepEqual(await syncStockWithOrders(off, [serverOrder("NUA-A", "pagado")], NOW), []);
  assert.equal(off.store.getState().dirty, false);
  assert.equal(stockLedgerFile(off.store.getState()), null, "sin usar la función no se crea el archivo");

  // Encendido.
  const settings = parseSettings({ stock: { auto: true, since: SINCE } });
  const on = createAdminState(catalog, settings);
  assert.equal(stockIsAutomatic(on), true);
  const moves = await syncStockWithOrders(on, [serverOrder("NUA-A", "pagado")], NOW);
  assert.equal(moves.length, 1);
  const state = on.store.getState();
  assert.equal(state.products.find((product) => product.id === "p001")?.stock, 8);
  assert.equal(state.dirty, true, "queda «con cambios sin publicar»");
  assert.deepEqual([...await ordersWithStockTaken(on, [serverOrder("NUA-A", "pagado"), serverOrder("NUA-B", "nuevo")])], ["NUA-A"]);

  // Otra pasada (abrir «Pedidos» de nuevo) no descuenta otra vez ni ensucia el estado.
  on.markSaved(state);
  assert.equal(on.store.getState().dirty, false);
  assert.deepEqual(await syncStockWithOrders(on, [serverOrder("NUA-A", "pagado")], NOW), []);
  assert.equal(on.store.getState().dirty, false);

  // La cuenta viaja con el catálogo en el mismo guardado.
  const file = stockLedgerFile(on.store.getState());
  assert.ok(file !== null);
  assert.equal(file.path, STOCK_LEDGER_PATH);
  assert.deepEqual(parseLedger(JSON.parse(await file.data.text())), on.store.getState().stockLedger);
  // Si solo cambia la cuenta, guardar un estado anterior no da el cambio por guardado.
  await syncStockWithOrders(on, [serverOrder("NUA-A", "cancelado")], NOW);
  assert.equal(on.store.getState().products.find((product) => product.id === "p001")?.stock, 10);
  assert.equal(on.markSaved(state), false);

  // Los datos de la tienda: sin fecha de inicio válida, se trata como apagado.
  assert.deepEqual(parseSettings({ stock: { auto: true } }).stock, { auto: false, since: null });
  assert.deepEqual(parseSettings({ stock: { auto: true, since: "ayer" } }).stock, { auto: false, since: null });
  assert.deepEqual(parseSettings({ stock: { auto: false, since: SINCE } }).stock, { auto: false, since: null });
  assert.deepEqual(parseSettings({ stock: { auto: true, since: SINCE } }).stock, { auto: true, since: SINCE });
  assert.deepEqual(DEFAULT_SETTINGS.stock, { auto: false, since: null });
});

test("las tres formas de guardar del panel incluyen la cuenta de pedidos descontados", () => {
  /** @param {string} path */
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  assert.equal((read("js/admin/ui/save-panel.js").match(/stockLedgerFile\(state\)/g) ?? []).length, 2, "carpeta y ZIP");
  assert.equal((read("js/admin/ui/github-publish.js").match(/stockLedgerFile\(state\)/g) ?? []).length, 1, "GitHub");
  assert.ok(read("js/admin/catalog-source.js").includes("STOCK_LEDGER_PATH"));
});
