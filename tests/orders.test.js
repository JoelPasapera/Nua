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
import { RESEND_WINDOW_MS, cartSignature, listReferenceAfterEmptying, listReferenceFor } from "../js/data/order-session.js";
import { priceOrder } from "../server/checkout.js";
import { guarded } from "../server/http.js";
import { reconcile } from "../server/orders/reconcile.js";
import { registerOrder, listOrdersForAdmin, sameItems, updateOrderStatus } from "../server/orders/order-api.js";
import { PAYER_KEEP_DAYS, TRACE_KEEP_DAYS, countRecentOrders, forgetOldPayers, insertOrder, listOrders } from "../server/orders/order-db.js";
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

  assert.deepEqual(reconcile(order, payment({})), { status: "pagado", problem: null, matches: true, record: true });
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
  // Un pago aprobado en otra moneda no cuenta como pagado.
  assert.equal(reconcile(order, payment({ currency: "USD" })).status, "revisar");
  assert.equal(reconcile(order, payment({ currency: "PEN" })).status, "pagado");
});

test("conciliación con varios pagos: el aprobado no se pisa y el cobro doble se avisa", () => {
  /** @param {Partial<import("../server/mercadopago.js").PaymentSummary>} changes */
  const payment = (changes) => ({ id: "222", status: "approved", statusDetail: "", amountCents: 1180, method: "visa", reference: "NUA-ABC234", approvedAt: null, ...changes });
  const paid = { reference: "NUA-ABC234", status: /** @type {const} */ ("pagado"), totalCents: 1180, problem: null, payment: { id: "222", status: "approved" } };

  // El aviso de un intento rechazado anterior llega tarde: no cambia nada ni se registra.
  assert.deepEqual(reconcile(paid, payment({ id: "111", status: "rejected" })), { status: "pagado", problem: null, matches: true, record: false });
  // El mismo pago avisado otra vez: nada, aunque el dueño ya lo haya entregado o cancelado.
  assert.deepEqual(reconcile({ ...paid, status: "cancelado" }, payment({})), { status: "cancelado", problem: null, matches: true, record: false });
  // Segundo pago aprobado: cobro doble, se conserva el primero como pago del pedido.
  const double = reconcile(paid, payment({ id: "333" }));
  assert.equal(double.status, "revisar");
  assert.equal(double.record, false);
  assert.match(/** @type {string} */ (double.problem), /dos pagos aprobados.*222.*333/);
  // La devolución de ese segundo cobro no toca el pedido.
  assert.equal(reconcile({ ...paid, status: "revisar", problem: "x" }, payment({ id: "333", status: "refunded" })).record, false);
  // La devolución del pago registrado sí.
  assert.equal(reconcile(paid, payment({ status: "refunded" })).status, "revisar");

  // Con un pago pendiente registrado, un rechazo de otro intento no lo tapa; un aprobado sí lo reemplaza.
  const waiting = { reference: "NUA-ABC234", status: /** @type {const} */ ("esperando_pago"), totalCents: 1180, problem: null, payment: { id: "111", status: "pending" } };
  assert.equal(reconcile(waiting, payment({ id: "099", status: "rejected" })).record, false);
  assert.deepEqual(reconcile(waiting, payment({})), { status: "pagado", problem: null, matches: true, record: true });
  // Un motivo de revisión ya anotado no se borra por un intento fallido.
  const flagged = { ...waiting, status: /** @type {const} */ ("revisar"), problem: "Se pagó de menos.", payment: { id: "111", status: "rejected" } };
  assert.equal(reconcile(flagged, payment({ id: "112", status: "rejected" })).problem, "Se pagó de menos.");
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
  assert.ok(checkPayment({ ...ok, order: null }, null, 1180).warning, "pago abierto en otro navegador, sin registro en el servidor");
  // Pago que termina en otro navegador: el código viene en la dirección de regreso y el servidor entrega el pedido.
  assert.deepEqual(checkPayment(ok, null, 0), { itemsFrom: "server", warning: null });
  // El servidor no confirmó el código (no era el de este pago): no es el pedido abierto aquí.
  const unconfirmed = checkPayment({ reference: "", amountCents: 1180, order: null }, saved, 1180);
  assert.equal(unconfirmed.itemsFrom, "none");
  assert.match(unconfirmed.warning ?? "", /no corresponde a tu último pedido/);
});

test("textos de WhatsApp con lo pagado y solo con el pago", () => {
  const note = /** @type {const} */ ({ method: "Mercado Pago", status: "approved", operation: "987", reference: "NUA-ABC234", amountCents: 1180 });
  const text = formatPaidOrderText([{ title: "Peine", quantity: 2, unitCents: 590 }], 1180, note, "Núa", new Date(2026, 10, 29));
  assert.match(text, /• 2 × Peine: S\/\s11\.80/);
  assert.match(text, /operación N\.º 987, pedido NUA-ABC234/);
  assert.match(formatPaymentOnlyText(note, "Núa"), /^Hola, hice un pago en Núa\.\n/);
  // Sin código confirmado, el mensaje cita solo la operación (sin «pedido» vacío).
  const withoutReference = formatPaymentOnlyText({ ...note, reference: "" }, "Núa");
  assert.match(withoutReference, /\(operación N\.º 987\)\./);
  assert.equal(withoutReference.includes(", pedido"), false);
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
    assert.equal(own.reference, reference);
    // Sin el código (o con otro) no se ve qué se compró, ni se averigua el código para pedirlo después.
    for (const query of ["id=111&ref=NUA-ZZZ999", "id=111"]) {
      const stranger = await (await paymentStatus({ request: request("GET", `/api/pago/estado?${query}`), env })).json();
      assert.equal(stranger.order, null);
      assert.equal(stranger.reference, "");
      assert.equal(JSON.stringify(stranger).includes(reference), false);
    }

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

test("cobro en línea: si la base de datos falla, se cobra igual", async () => {
  /** Base caída: cualquier consulta falla. */
  const brokenDb = /** @type {import("../server/db.js").D1Database} */ (/** @type {unknown} */ ({
    prepare: () => { throw new Error("D1_ERROR: base no disponible"); },
    batch: async () => { throw new Error("D1_ERROR: base no disponible"); },
  }));
  const env = { ASSETS, TIENDA_DB: brokenDb, MP_ACCESS_TOKEN: "TEST-1" };
  const mp = mockMercadoPago({});
  const originalError = console.error;
  console.error = () => {};
  try {
    const response = await createCheckout({
      request: request("POST", "/api/pago/crear", { reference: "NUA-ABC234", lines: [{ productId: "p3", variantId: "unica", qty: 1 }] }),
      env,
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.match(data.checkoutUrl, /^https:\/\/www\.mercadopago\.com\.pe\//);
    // Sin base no se sabe si el código propuesto es de un pedido cerrado: el cobro lleva uno nuevo.
    assert.ok(isOrderReference(data.reference));
    assert.notEqual(data.reference, "NUA-ABC234");
    assert.equal(mp.preferences[0].external_reference, data.reference);
  } finally {
    console.error = originalError;
    mp.restore();
  }

  // Al volver de pagar pasa lo mismo: el cliente ve su pago aunque el pedido no se pueda conciliar todavía.
  const paid = mockMercadoPago({ 111: { id: 111, status: "approved", transaction_amount: 5.9, payment_method_id: "visa", external_reference: "NUA-ABC234" } });
  console.error = () => {};
  try {
    const status = await paymentStatus({ request: request("GET", "/api/pago/estado?id=111&ref=NUA-ABC234"), env });
    assert.equal(status.status, 200);
    const data = await status.json();
    assert.equal(data.status, "approved");
    assert.equal(data.reference, "NUA-ABC234");
    assert.equal(data.order, null);
    // El aviso de Mercado Pago, en cambio, responde 500 para que lo reintente cuando la base vuelva.
    const notice = await webhook({ request: request("POST", "/api/pago/webhook", { type: "payment", data: { id: "111" } }), env });
    assert.equal(notice.status, 500);
  } finally {
    console.error = originalError;
    paid.restore();
  }
});

test("webhook: número de pago desde el cuerpo o la dirección", () => {
  assert.equal(paymentIdFromNotice(new URL("https://x/w?topic=payment&id=42"), null), "42");
  assert.equal(paymentIdFromNotice(new URL("https://x/w"), { type: "payment", data: { id: 7 } }), "7");
  assert.equal(paymentIdFromNotice(new URL("https://x/w"), { type: "payment", data: { id: "7; DROP" } }), null);
  assert.equal(paymentIdFromNotice(new URL("https://x/w?topic=merchant_order&id=1"), null), null);
});

/* ---------------------- Un solo código por pedido ---------------------- */

test("el código de una lista se conserva mientras no cambie, y se renueva un día después de enviarla", () => {
  let counter = 0;
  const generate = () => `NUA-AAAAA${"BCDEFGH"[counter++]}`;
  const first = listReferenceFor(null, "a×1", 1000, generate);
  assert.deepEqual(first, { reference: "NUA-AAAAAB", signature: "a×1", sentAt: null });
  // Sin enviar, la misma lista conserva su código por mucho que pase el tiempo.
  assert.equal(listReferenceFor(first, "a×1", 1000 + 30 * RESEND_WINDOW_MS, generate), first);
  // Otra lista: otro código.
  assert.equal(listReferenceFor(first, "a×2", 2000, generate).reference, "NUA-AAAAAC");
  // Enviada: dentro del día es el mismo pedido (doble toque, WhatsApp y luego pago en línea)…
  const sent = { ...first, sentAt: 5000 };
  assert.equal(listReferenceFor(sent, "a×1", 5000 + RESEND_WINDOW_MS - 1, generate), sent);
  // …y después es una recompra: código nuevo, aún sin enviar.
  const again = listReferenceFor(sent, "a×1", 5000 + RESEND_WINDOW_MS, generate);
  assert.equal(again.reference, "NUA-AAAAAD");
  assert.equal(again.sentAt, null);
  // Un código guardado con mala forma no se reutiliza.
  assert.equal(listReferenceFor({ reference: "roto", signature: "a×1", sentAt: null }, "a×1", 1, generate).reference, "NUA-AAAAAE");

  // Vaciar una lista ya enviada retira su código: armar otra vez lo mismo es otro pedido…
  assert.equal(listReferenceAfterEmptying(sent), null);
  assert.equal(listReferenceFor(listReferenceAfterEmptying(sent), "a×1", 6000, generate).reference, "NUA-AAAAAF");
  // …pero una que aún no se envió lo conserva («Vaciar» y «Deshacer» no cambian nada).
  assert.equal(listReferenceAfterEmptying(first), first);
  assert.equal(listReferenceAfterEmptying(null), null);
});

test("el panel cuenta el Yape declarado y el pago en línea cuando un pedido trae los dos", () => {
  /** @type {import("../js/data/orders-api.js").OrderView} */
  const base = {
    reference: "NUA-ABC234", createdAt: "2026-11-30T15:00:00.000Z", updatedAt: "2026-11-30T15:00:00.000Z",
    channel: "whatsapp", status: "nuevo", items: [], totalCents: 4280, payerName: "", payment: null, problem: null,
  };
  const approved = { id: "500108", status: "approved", amountCents: 4280, method: "visa", approvedAt: null };

  assert.equal(paymentSummary(base), "Coordina el pago por WhatsApp.");
  assert.equal(paymentSummary({ ...base, channel: "mercadopago" }), "Aún no llega el pago de Mercado Pago.");
  assert.match(paymentSummary({ ...base, channel: "yape", payerName: "María Quispe" }), /^Dice que yapeó S\/\s42\.80 a nombre de María Quispe\. Compruébalo en tu app de Yape/);
  assert.match(paymentSummary({ ...base, channel: "yape" }), /^Dice que yapeó S\/\s42\.80\. Compruébalo/);
  assert.match(paymentSummary({ ...base, payment: approved }), /^Mercado Pago: aprobado, S\/\s42\.80 \(operación 500108, visa\)$/);

  // Envió la lista con Yape y luego la pagó en línea: pueden haber llegado dos pagos.
  const both = paymentSummary({ ...base, channel: "yape", payerName: "María Quispe", payment: approved });
  assert.match(both, /^Mercado Pago: aprobado/);
  assert.match(both, /Antes dijo que yapeó S\/\s42\.80 a nombre de María Quispe: si ese Yape también llegó, hay un pago de más/);
  // Si el pago en línea no se aprobó, el Yape sigue siendo lo que hay que comprobar.
  const rejected = paymentSummary({ ...base, channel: "yape", payment: { ...approved, status: "rejected" } });
  assert.match(rejected, /^Mercado Pago: rechazado/);
  assert.match(rejected, /Además dice que yapeó S\/\s42\.80: compruébalo en tu app de Yape/);
});

test("precio tolerante: un pedido ya enviado se anota aunque no cuadre con el catálogo", () => {
  const lines = [
    { productId: "p1", variantId: "coco", qty: 4 },
    { productId: "p1", variantId: "lavanda", qty: 3 },
    { productId: "retirado", variantId: "unica", qty: 1 },
    { productId: "p3", variantId: "unica", qty: 1 },
  ];
  // Para cobrar, la primera diferencia detiene el pedido.
  assert.throws(() => priceOrder(CATALOG, lines), /solo quedan 5/);
  // Para registrar, se anota lo reconocible y se explica lo demás, una vez por producto.
  const priced = priceOrder(CATALOG, lines, new Date(), { lenient: true });
  assert.deepEqual(priced.items.map((item) => item.id), ["p1:coco", "p1:lavanda", "p3:unica"]);
  assert.equal(priced.totalCents, 7 * 1290 + 590);
  assert.equal(priced.issues.length, 2);
  assert.match(priced.issues.join(" "), /más unidades de las que quedan \(5\)/);
  assert.match(priced.issues.join(" "), /ya no está en el catálogo/);
  // Una cantidad absurda no es un catálogo viejo: se rechaza siempre.
  assert.throws(() => priceOrder(CATALOG, [{ productId: "p3", variantId: "unica", qty: 500 }], new Date(), { lenient: true }), /entre 1 y 20/);
  // En modo estricto la lista de avisos va vacía.
  assert.deepEqual(priceOrder(CATALOG, [{ productId: "p3", variantId: "unica", qty: 1 }]).issues, []);
});

test("registro tolerante: el pedido de WhatsApp aparece en el panel con su aviso", async () => {
  const env = { ASSETS, TIENDA_DB: fakeD1() };
  const tooMany = { reference: "NUA-KLM234", channel: "whatsapp", lines: [{ productId: "p1", variantId: "coco", qty: 9 }] };
  assert.equal((await registerOrder(request("POST", "/api/pedidos", tooMany), env)).status, 201);
  const { orders } = await (await listOrdersForAdmin(request("GET", "/api/pedidos", undefined, ADMIN), env, github)).json();
  assert.equal(orders[0].status, "nuevo");
  assert.match(orders[0].problem, /Revísalo con el cliente.*solo|Revísalo con el cliente.*quedan/);
  // Si no se reconoce ningún producto, no hay nada que anotar.
  const unknown = { reference: "NUA-NPQ345", channel: "whatsapp", lines: [{ productId: "retirado", variantId: "unica", qty: 1 }] };
  assert.equal((await registerOrder(request("POST", "/api/pedidos", unknown), env)).status, 422);
});

test("WhatsApp y pago en línea de la misma lista son un solo pedido", async () => {
  const env = { ASSETS, TIENDA_DB: fakeD1(), MP_ACCESS_TOKEN: "TEST-1" };
  /** @type {Record<string, Record<string, unknown>>} */
  const payments = {};
  const mp = mockMercadoPago(payments);
  const lines = [{ productId: "p3", variantId: "unica", qty: 2 }];
  /** @returns {Promise<any[]>} */
  const orders = async () => (await (await listOrdersForAdmin(request("GET", "/api/pedidos", undefined, ADMIN), env, github)).json()).orders;
  try {
    // 1. El cliente envía la lista por WhatsApp y luego abre el pago en línea con el mismo código.
    await registerOrder(request("POST", "/api/pedidos", { reference: "NUA-ABC234", channel: "whatsapp", lines }), env);
    const checkout = await (await createCheckout({ request: request("POST", "/api/pago/crear", { reference: "NUA-ABC234", lines }), env })).json();
    assert.equal(checkout.reference, "NUA-ABC234", "se cobra sobre el mismo pedido");
    assert.equal(mp.preferences[0].external_reference, "NUA-ABC234");
    let list = await orders();
    assert.equal(list.length, 1);
    assert.equal(list[0].status, "nuevo", "abrir el cobro no esconde un pedido por atender");
    assert.equal(list[0].channel, "whatsapp");

    // 2. Paga: el mismo pedido queda pagado.
    payments["111"] = { id: 111, status: "approved", transaction_amount: 11.8, payment_method_id: "visa", external_reference: "NUA-ABC234", currency_id: "PEN" };
    await webhook({ request: request("POST", "/api/pago/webhook", { type: "payment", data: { id: "111" } }), env });
    list = await orders();
    assert.equal(list.length, 1);
    assert.equal(list[0].status, "pagado");
    assert.match(paymentSummary(list[0]), /Mercado Pago: aprobado/);

    // 3. Un rechazo anterior que avisa tarde no pisa el pago aprobado.
    payments["100"] = { id: 100, status: "rejected", transaction_amount: 11.8, payment_method_id: "visa", external_reference: "NUA-ABC234" };
    await webhook({ request: request("POST", "/api/pago/webhook", { type: "payment", data: { id: "100" } }), env });
    list = await orders();
    assert.equal(list[0].status, "pagado");
    assert.equal(list[0].payment.id, "111");

    // 4. Un segundo pago aprobado del mismo pedido: cobro doble, a revisar, sin perder el primero.
    payments["222"] = { id: 222, status: "approved", transaction_amount: 11.8, payment_method_id: "yape", external_reference: "NUA-ABC234" };
    await webhook({ request: request("POST", "/api/pago/webhook", { type: "payment", data: { id: "222" } }), env });
    list = await orders();
    assert.equal(list[0].status, "revisar");
    assert.match(list[0].problem, /dos pagos aprobados/);
    assert.equal(list[0].payment.id, "111");

    // 5. Volver a pagar la misma lista con un pedido ya cerrado abre un pedido nuevo.
    const again = await (await createCheckout({ request: request("POST", "/api/pago/crear", { reference: "NUA-ABC234", lines }), env })).json();
    assert.notEqual(again.reference, "NUA-ABC234");
    assert.equal((await orders()).length, 2);

    // 6. Mismo código pero otra lista (no debería pasar): tampoco se mezcla.
    await registerOrder(request("POST", "/api/pedidos", { reference: "NUA-DEF567", channel: "whatsapp", lines }), env);
    const other = await (await createCheckout({ request: request("POST", "/api/pago/crear", { reference: "NUA-DEF567", lines: [{ productId: "p3", variantId: "unica", qty: 5 }] }), env })).json();
    assert.notEqual(other.reference, "NUA-DEF567");
  } finally {
    mp.restore();
  }
});

test("un cobro abandonado que termina por WhatsApp pasa a pedido por atender", async () => {
  const env = { ASSETS, TIENDA_DB: fakeD1(), MP_ACCESS_TOKEN: "TEST-1" };
  const mp = mockMercadoPago({});
  const lines = [{ productId: "p3", variantId: "unica", qty: 1 }];
  try {
    const checkout = await (await createCheckout({ request: request("POST", "/api/pago/crear", { reference: "NUA-GHJ789", lines }), env })).json();
    assert.equal(checkout.reference, "NUA-GHJ789");
    // Volver a abrir el cobro de la misma lista no crea otro pedido.
    await createCheckout({ request: request("POST", "/api/pago/crear", { reference: "NUA-GHJ789", lines }), env });
    await registerOrder(request("POST", "/api/pedidos", { reference: "NUA-GHJ789", channel: "yape", payerName: "Ana", lines }), env);
    const { orders } = await (await listOrdersForAdmin(request("GET", "/api/pedidos", undefined, ADMIN), env, github)).json();
    assert.equal(orders.length, 1);
    assert.equal(orders[0].status, "nuevo");
    assert.equal(orders[0].channel, "yape");
    assert.equal(orders[0].payerName, "Ana");
  } finally {
    mp.restore();
  }
});

test("sameItems compara productos, cantidades y precios sin importar el orden", () => {
  const a = [{ id: "p1:coco", title: "A", quantity: 2, unitCents: 1290 }, { id: "p3:unica", title: "B", quantity: 1, unitCents: 590 }];
  assert.equal(sameItems(a, [a[1], a[0]]), true);
  assert.equal(sameItems(a, [a[0]]), false);
  assert.equal(sameItems(a, [a[0], { ...a[1], quantity: 2 }]), false);
  assert.equal(sameItems(a, [a[0], { ...a[1], unitCents: 600 }]), false, "si cambió el precio, es otro pedido");
});

test("límite por persona: tampoco se pueden abrir cobros sin fin", async () => {
  const env = { ASSETS, TIENDA_DB: fakeD1(), MP_ACCESS_TOKEN: "TEST-1" };
  const mp = mockMercadoPago({});
  try {
    const lines = [{ productId: "p3", variantId: "unica", qty: 1 }];
    let last = 200;
    for (let attempt = 0; attempt < 31; attempt += 1) {
      last = (await createCheckout({ request: request("POST", "/api/pago/crear", { lines }), env })).status;
    }
    assert.equal(last, 429);
    assert.equal(mp.preferences.length, 30, "el intento 31 no llega a Mercado Pago");
  } finally {
    mp.restore();
  }
});

test("un fallo inesperado en una ruta responde JSON, no la página de error de Cloudflare", async () => {
  const response = await guarded("prueba", "No se pudo.", async () => { throw new Error("base caída"); });
  assert.equal(response.status, 500);
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  assert.deepEqual(await response.json(), { error: "No se pudo." });
});

/* ---------------- Lo que deja de hacer falta, se suelta ---------------- */

test("la huella de quien hizo el pedido se borra a los pocos días; el pedido queda", async () => {
  const db = fakeD1();
  const day = (/** @type {number} */ offset) => new Date(Date.UTC(2026, 10, 1 + offset, 15));
  /** @param {string} reference */
  const order = (reference) => ({ reference, channel: /** @type {const} */ ("whatsapp"), status: /** @type {const} */ ("nuevo"), items: [], totalCents: 1000, payerName: "" });
  /** @param {string} reference */
  const trace = async (reference) => (await db.prepare("SELECT client_key FROM pedidos WHERE reference = ?").bind(reference).first())?.client_key;

  await insertOrder(db, order("NUA-AAA222"), "huella-del-dia-1", day(0));
  await insertOrder(db, order("NUA-BBB333"), "huella-del-dia-2", day(1));
  // Al día siguiente todavía sirven para el límite por hora.
  assert.equal(await trace("NUA-AAA222"), "huella-del-dia-1");
  assert.equal(await countRecentOrders(db, "huella-del-dia-2", day(0)), 1);

  // Un pedido nuevo, pasados más de TRACE_KEEP_DAYS, limpia las huellas viejas.
  await insertOrder(db, order("NUA-CCC444"), "huella-del-dia-4", day(TRACE_KEEP_DAYS + 2));
  assert.equal(await trace("NUA-AAA222"), "");
  assert.equal(await trace("NUA-BBB333"), "");
  assert.equal(await trace("NUA-CCC444"), "huella-del-dia-4");
  assert.equal((await listOrders(db, 10)).length, 3, "los pedidos siguen todos ahí");
});

test("el nombre del Yape se borra del pedido pasado el plazo de reclamos", async () => {
  const db = fakeD1();
  const now = new Date(Date.UTC(2026, 11, 1, 15));
  const daysAgo = (/** @type {number} */ days) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  /**
   * @param {string} reference
   * @param {string} payerName
   */
  const yape = (reference, payerName) => ({ reference, channel: /** @type {const} */ ("yape"), status: /** @type {const} */ ("nuevo"), items: [], totalCents: 2500, payerName });

  await insertOrder(db, yape("NUA-VVV222", "Ana Torres"), "k1", daysAgo(PAYER_KEEP_DAYS + 3));
  await insertOrder(db, yape("NUA-NNN333", "Luis Rojas"), "k2", daysAgo(PAYER_KEEP_DAYS - 3));
  await forgetOldPayers(db, now);

  const byReference = new Map((await listOrders(db, 10)).map((item) => [item.reference, item]));
  assert.equal(byReference.get("NUA-VVV222")?.payerName, "", "el antiguo ya no dice de quién era");
  assert.equal(byReference.get("NUA-VVV222")?.totalCents, 2500, "pero conserva lo que se pidió");
  assert.equal(byReference.get("NUA-NNN333")?.payerName, "Luis Rojas", "el reciente sigue igual");
});
