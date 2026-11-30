// @ts-check

/**
 * @file Pruebas de los pedidos: código, estados, conciliación de pagos con su
 * pedido, registro desde la tienda, cobro en línea con aviso de Mercado Pago
 * (webhook), consulta al volver, panel y textos de WhatsApp.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { fakeD1 } from "./helpers/fake-d1.js";
import { isOrderReference, newOrderReference } from "../js/domain/order-reference.js";
import { canTransition } from "../js/domain/order-status.js";
import { checkPayment } from "../js/domain/payment-check.js";
import { formatPaidOrderText, formatPaymentOnlyText } from "../js/domain/order-list.js";
import { cartSignature } from "../js/data/order-session.js";
import { reconcile } from "../server/orders/reconcile.js";
import { registerOrder, listOrdersForAdmin, updateOrderStatus } from "../server/orders/order-api.js";
import { onRequestPost as createCheckout } from "../functions/api/pago/crear.js";
import { onRequestGet as paymentStatus } from "../functions/api/pago/estado.js";
import { onRequestPost as webhook, paymentIdFromNotice } from "../functions/api/pago/webhook.js";
import { paymentSummary, pendingCount } from "../js/admin/ui/orders-dialog.js";

const CATALOG = {
  products: [
    { id: "p1", name: "Jabón", price: 1290, stock: 5, variantName: "Aroma", variants: [{ id: "lavanda", label: "Lavanda" }, { id: "coco", label: "Coco" }] },
    { id: "p3", name: "Peine", price: 590, stock: 50 },
  ],
};
const ASSETS = { fetch: async () => new Response(JSON.stringify(CATALOG)) };

/** GitHub simulado: solo "ghp_buenobuenobuenobueno" puede escribir. */
/** @type {typeof fetch} */
const github = async (_url, init) => {
  const push = (new Headers(init?.headers).get("Authorization") ?? "").includes("ghp_buenobuenobuenobueno");
  return new Response(JSON.stringify({ permissions: { push } }));
};
const ADMIN = { Authorization: "Bearer ghp_buenobuenobuenobueno" };

/**
 * @param {string} method
 * @param {string} path
 * @param {unknown} [body]
 * @param {Record<string, string>} [headers]
 */
function request(method, path, body, headers = {}) {
  return new Request(`https://nua.pages.dev${path}`, {
    method,
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.9", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/**
 * Mercado Pago simulado: preferencias y pagos guardados en memoria.
 * @param {Record<string, Record<string, unknown>>} payments  id → pago de la API.
 * @returns {{ restore: () => void, preferences: Record<string, unknown>[] }}
 */
function mockMercadoPago(payments) {
  const original = globalThis.fetch;
  /** @type {Record<string, unknown>[]} */
  const preferences = [];
  globalThis.fetch = /** @type {typeof fetch} */ (async (input, init) => {
    const url = String(input);
    if (url.endsWith("/checkout/preferences")) {
      preferences.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ id: "pref-1", init_point: "https://www.mercadopago.com.pe/checkout/v1/redirect?pref_id=pref-1" }));
    }
    const match = /\/v1\/payments\/(\d+)$/.exec(url);
    const payment = match === null ? undefined : payments[match[1]];
    return payment === undefined ? new Response("{}", { status: 404 }) : new Response(JSON.stringify(payment));
  });
  return { preferences, restore: () => { globalThis.fetch = original; } };
}

/* -------------------------------- Dominio -------------------------------- */

test("código de pedido y estados", () => {
  const reference = newOrderReference();
  assert.ok(isOrderReference(reference));
  assert.equal(isOrderReference("NUA-0OI1AB"), false, "sin caracteres confusos");
  assert.equal(isOrderReference("nua-ABCDEF"), false);
  assert.ok(canTransition("nuevo", "pagado"));
  assert.ok(canTransition("pagado", "entregado"));
  assert.equal(canTransition("entregado", "nuevo"), false);
  assert.equal(canTransition("nuevo", "esperando_pago"), false, "ese estado solo lo pone el servidor");
});

test("conciliación: solo el pago exacto del mismo pedido lo marca pagado", () => {
  const order = { reference: "NUA-ABC234", status: /** @type {const} */ ("esperando_pago"), totalCents: 1180 };
  /** @param {Partial<import("../server/mercadopago.js").PaymentSummary>} changes */
  const payment = (changes) => ({ id: "1", status: "approved", statusDetail: "", amountCents: 1180, method: "yape", reference: "NUA-ABC234", approvedAt: null, ...changes });

  assert.deepEqual(reconcile(order, payment({})), { status: "pagado", problem: null, matches: true });
  const short = reconcile(order, payment({ amountCents: 500 }));
  assert.equal(short.status, "revisar");
  assert.match(/** @type {string} */ (short.problem), /S\/ 5\.00.*S\/ 11\.80/);
  const other = reconcile(order, payment({ reference: "NUA-ZZZ999" }));
  assert.equal(other.status, "esperando_pago", "un pago de otro pedido no cambia nada");
  assert.equal(other.matches, false);
  assert.equal(reconcile(order, payment({ status: "pending" })).status, "esperando_pago");
  assert.equal(reconcile(order, payment({ status: "rejected" })).status, "esperando_pago");
  assert.equal(reconcile({ ...order, status: "pagado" }, payment({ status: "refunded" })).status, "revisar");
  assert.equal(reconcile({ ...order, status: "entregado" }, payment({})).status, "entregado");
  assert.equal(reconcile({ ...order, status: "cancelado" }, payment({})).status, "revisar");
});

test("comprobación en la tienda: el mensaje cuenta lo que se pagó", () => {
  const saved = { reference: "NUA-ABC234", totalCents: 1180 };
  const ok = { reference: "NUA-ABC234", amountCents: 1180, order: { totalCents: 1180, matches: true } };
  assert.deepEqual(checkPayment(ok, saved, 9999), { itemsFrom: "server", warning: null });
  // Pago reutilizado de otro pedido.
  assert.equal(checkPayment({ ...ok, reference: "NUA-ZZZ999" }, saved, 1180).itemsFrom, "none");
  assert.ok(checkPayment({ ...ok, order: { totalCents: 1180, matches: false } }, saved, 1180).warning);
  // Sin base de datos: la lista actual solo se usa si suma lo pagado.
  assert.deepEqual(checkPayment({ ...ok, order: null }, saved, 1180), { itemsFrom: "cart", warning: null });
  assert.deepEqual(checkPayment({ ...ok, order: null }, saved, 30000), { itemsFrom: "none", warning: null });
  assert.ok(checkPayment({ ...ok, order: null, amountCents: 500 }, saved, 500).warning);
  assert.ok(checkPayment({ ...ok, order: null }, null, 1180).warning, "pago abierto en otro navegador");
});

test("textos de WhatsApp con lo pagado y solo con el pago", () => {
  const note = /** @type {const} */ ({ method: "Mercado Pago", status: "approved", operation: "987", reference: "NUA-ABC234", amountCents: 1180 });
  const text = formatPaidOrderText([{ title: "Peine", quantity: 2, unitCents: 590 }], 1180, note, "Núa", new Date(2026, 10, 29));
  assert.match(text, /• 2 × Peine: S\/\s11\.80/);
  assert.match(text, /operación N\.º 987, pedido NUA-ABC234/);
  assert.match(formatPaymentOnlyText(note, "Núa"), /^Hola, hice un pago en Núa\.\n/);
  assert.equal(cartSignature([{ productId: "b", variantId: "x", qty: 1 }, { productId: "a", variantId: "y", qty: 2 }]), "a/y×2,b/x×1");
});

/* --------------------------------- API ---------------------------------- */

test("registro desde la tienda: precios del catálogo y sin duplicar", async () => {
  const env = { ASSETS, TIENDA_DB: fakeD1() };
  const body = { reference: "NUA-ABC234", channel: "yape", payerName: " Ana  Q ", lines: [{ productId: "p3", variantId: "unica", qty: 2, price: 1 }] };
  const first = await registerOrder(request("POST", "/api/pedidos", body), env);
  assert.equal(first.status, 201);
  assert.equal((await first.json()).totalCents, 1180, "el precio enviado por el navegador se ignora");
  // Doble clic: mismo código, otro contenido → se conserva el primero.
  await registerOrder(request("POST", "/api/pedidos", { ...body, lines: [{ productId: "p1", variantId: "coco", qty: 1 }] }), env);
  const list = await (await listOrdersForAdmin(request("GET", "/api/pedidos", undefined, ADMIN), env, github)).json();
  assert.equal(list.orders.length, 1);
  assert.equal(list.orders[0].status, "nuevo");
  assert.equal(list.orders[0].channel, "yape");
  assert.equal(list.orders[0].payerName, "Ana Q");
  assert.equal(list.orders[0].totalCents, 1180);

  // Primero por WhatsApp y luego «Ya yapeé» con la misma lista: un solo pedido, ahora con Yape.
  const plain = { reference: "NUA-GHJ789", channel: "whatsapp", lines: [{ productId: "p3", variantId: "unica", qty: 1 }] };
  await registerOrder(request("POST", "/api/pedidos", plain), env);
  await registerOrder(request("POST", "/api/pedidos", { ...plain, channel: "yape", payerName: "Luis" }), env);
  const both = (await (await listOrdersForAdmin(request("GET", "/api/pedidos", undefined, ADMIN), env, github)).json()).orders.find((/** @type {any} */ order) => order.reference === "NUA-GHJ789");
  assert.equal(both.channel, "yape");
  assert.equal(both.payerName, "Luis");

  assert.equal((await registerOrder(request("POST", "/api/pedidos", { ...body, reference: "hola" }), env)).status, 400);
  assert.equal((await registerOrder(request("POST", "/api/pedidos", body), { ASSETS })).status, 503);
  assert.equal((await listOrdersForAdmin(request("GET", "/api/pedidos"), env, github)).status, 401);
});

test("cobro en línea: se registra, el webhook lo concilia y la tienda ve lo pagado", async () => {
  const env = { ASSETS, TIENDA_DB: fakeD1(), MP_ACCESS_TOKEN: "TEST-1" };
  /** @type {Record<string, Record<string, unknown>>} */
  const payments = {};
  const mp = mockMercadoPago(payments);
  try {
    const created = await createCheckout({ request: request("POST", "/api/pago/crear", { lines: [{ productId: "p3", variantId: "unica", qty: 2 }] }), env });
    const { reference } = await created.json();
    assert.equal(mp.preferences[0].notification_url, "https://nua.pages.dev/api/pago/webhook");

    let list = await (await listOrdersForAdmin(request("GET", "/api/pedidos", undefined, ADMIN), env, github)).json();
    assert.equal(list.orders[0].status, "esperando_pago");

    // Pago aprobado por el monto exacto → el aviso de Mercado Pago lo marca pagado.
    payments["111"] = { id: 111, status: "approved", transaction_amount: 11.8, payment_method_id: "yape", external_reference: reference };
    const notice = await webhook({ request: request("POST", "/api/pago/webhook?type=payment&data.id=111", { type: "payment", data: { id: "111" } }), env });
    assert.equal((await notice.json()).status, "pagado");

    // La tienda, con el código correcto, recibe el detalle de lo pagado.
    const own = await (await paymentStatus({ request: request("GET", `/api/pago/estado?id=111&ref=${reference}`), env })).json();
    assert.equal(own.order.matches, true);
    assert.deepEqual(own.order.items.map((/** @type {any} */ item) => item.title), ["Peine"]);
    // Sin el código (o con otro) no se ve qué se compró.
    const stranger = await (await paymentStatus({ request: request("GET", "/api/pago/estado?id=111&ref=NUA-ZZZ999"), env })).json();
    assert.equal(stranger.order, null);

    // Otro pedido pagado con menos dinero → queda para revisar.
    const second = await (await createCheckout({ request: request("POST", "/api/pago/crear", { lines: [{ productId: "p1", variantId: "coco", qty: 1 }] }), env })).json();
    payments["222"] = { id: 222, status: "approved", transaction_amount: 1, payment_method_id: "visa", external_reference: second.reference };
    await webhook({ request: request("POST", "/api/pago/webhook", { type: "payment", data: { id: "222" } }), env });
    list = await (await listOrdersForAdmin(request("GET", "/api/pedidos", undefined, ADMIN), env, github)).json();
    const flagged = list.orders.find((/** @type {any} */ order) => order.reference === second.reference);
    assert.equal(flagged.status, "revisar");
    assert.match(flagged.problem, /S\/ 1\.00/);
    assert.equal(pendingCount(list.orders), 2);
    assert.match(paymentSummary(flagged), /Mercado Pago: aprobado, S\/\s1\.00/);

    // Avisos que no son de pagos se ignoran con 200.
    const ignored = await webhook({ request: request("POST", "/api/pago/webhook", { type: "merchant_order", data: { id: "5" } }), env });
    assert.equal(ignored.status, 200);
  } finally {
    mp.restore();
  }
});

test("panel: cambios de estado permitidos y prohibidos", async () => {
  const env = { ASSETS, TIENDA_DB: fakeD1() };
  await registerOrder(request("POST", "/api/pedidos", { reference: "NUA-DEF567", channel: "whatsapp", lines: [{ productId: "p3", variantId: "unica", qty: 1 }] }), env);
  /** @param {string} status */
  const change = (status) => updateOrderStatus(request("PATCH", "/api/pedidos/NUA-DEF567", { status }, ADMIN), env, "NUA-DEF567", github);
  assert.equal((await change("pagado")).status, 200);
  assert.equal((await change("entregado")).status, 200);
  assert.equal((await change("cancelado")).status, 409, "un entregado no se cancela");
  assert.equal((await change("inventado")).status, 422);
  assert.equal((await updateOrderStatus(request("PATCH", "/api/pedidos/NUA-ZZZ999", { status: "pagado" }, ADMIN), env, "NUA-ZZZ999", github)).status, 404);
});

test("webhook: número de pago desde el cuerpo o la dirección", () => {
  assert.equal(paymentIdFromNotice(new URL("https://x/w?topic=payment&id=42"), null), "42");
  assert.equal(paymentIdFromNotice(new URL("https://x/w"), { type: "payment", data: { id: 7 } }), "7");
  assert.equal(paymentIdFromNotice(new URL("https://x/w"), { type: "payment", data: { id: "7; DROP" } }), null);
  assert.equal(paymentIdFromNotice(new URL("https://x/w?topic=merchant_order&id=1"), null), null);
});
