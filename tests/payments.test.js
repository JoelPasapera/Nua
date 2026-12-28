// @ts-check

/**
 * @file Pruebas del cobro en línea: cálculo en el servidor, rutas de Cloudflare
 * (con Mercado Pago simulado) y lectura del regreso en la tienda.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OrderError, buildPreference, newOrderReference, priceOrder, readRequestedLines } from "../server/checkout.js";
import { onRequestPost } from "../functions/api/pago/crear.js";
import { onRequestGet } from "../functions/api/pago/estado.js";
import { cleanReturnUrl, readPaymentReturn } from "../js/domain/payment-return.js";
import { readSmallJson } from "../server/http.js";
import { parseCatalog } from "../js/data/catalog-loader.js";
import { MAX_PER_LINE_CAP } from "../js/data/commerce-rules.js";
import { isSoldOut, isVariantAvailable } from "../js/domain/availability.js";
import { priceInOrder, tiersOf, unitsAtBasePrice } from "../js/domain/line-price.js";

const CATALOG = {
  products: [
    { id: "p1", name: "Jabón", price: 1290, stock: 5, variantName: "Aroma", variants: [{ id: "lavanda", label: "Lavanda" }, { id: "coco", label: "Coco" }] },
    { id: "p2", name: "Toalla", price: 3990, stock: 0 },
    { id: "p3", name: "Peine", price: 590, stock: 50 },
  ],
};

test("priceOrder usa los precios del catálogo, suma repetidos y controla stock", () => {
  const order = priceOrder(CATALOG, [
    { productId: "p1", variantId: "lavanda", qty: 2 },
    { productId: "p3", variantId: "unica", qty: 3 },
    { productId: "p1", variantId: "lavanda", qty: 1 },
  ]);
  assert.deepEqual(order.items.map((item) => [item.id, item.title, item.quantity, item.unitCents]), [
    ["p1:lavanda", "Jabón (Aroma: Lavanda)", 3, 1290],
    ["p3:unica", "Peine", 3, 590],
  ]);
  assert.equal(order.totalCents, 3 * 1290 + 3 * 590);

  assert.throws(() => priceOrder(CATALOG, [{ productId: "p2", variantId: "unica", qty: 1 }]), /agotado/);
  // El stock es del producto: 3 lavanda + 3 coco = 6 > 5.
  assert.throws(() => priceOrder(CATALOG, [{ productId: "p1", variantId: "lavanda", qty: 3 }, { productId: "p1", variantId: "coco", qty: 3 }]), /solo quedan 5/);
  assert.throws(() => priceOrder(CATALOG, [{ productId: "p1", variantId: "menta", qty: 1 }]), OrderError);
  assert.throws(() => priceOrder(CATALOG, [{ productId: "nope", variantId: "unica", qty: 1 }]), /ya no está/);
  assert.throws(() => priceOrder(CATALOG, [{ productId: "p3", variantId: "unica", qty: 0 }]), /entre 1 y 20/);
});

test("readRequestedLines rechaza listas vacías o mal formadas", () => {
  assert.throws(() => readRequestedLines({ lines: [] }), /vacía/);
  assert.throws(() => readRequestedLines({ lines: [{ productId: "p1", variantId: "x", qty: 1.5 }] }), /incompletos/);
  // Un precio enviado por el navegador se ignora: solo se leen id, variante y cantidad.
  assert.deepEqual(readRequestedLines({ lines: [{ productId: "p1", variantId: "coco", qty: 1, price: 1 }] }), [{ productId: "p1", variantId: "coco", qty: 1 }]);
});

test("buildPreference arma ítems en soles y direcciones de regreso", () => {
  const pref = buildPreference(priceOrder(CATALOG, [{ productId: "p1", variantId: "coco", qty: 2 }]), "https://nua.pages.dev", "NUA-ABC234");
  assert.deepEqual(pref.items, [{ id: "p1:coco", title: "Jabón (Aroma: Coco)", quantity: 2, unit_price: 12.9, currency_id: "PEN" }]);
  assert.deepEqual(pref.back_urls, {
    success: "https://nua.pages.dev/?pago=aprobado",
    pending: "https://nua.pages.dev/?pago=pendiente",
    failure: "https://nua.pages.dev/?pago=rechazado",
  });
  assert.equal(pref.external_reference, "NUA-ABC234");
  assert.match(newOrderReference(), /^NUA-[A-HJ-NP-Z2-9]{6}$/);
});

/* ---------------------------- Rutas con Mercado Pago simulado ---------------------------- */

/**
 * Sustituye fetch global por uno que responde como Mercado Pago.
 * @param {(url: string, init?: RequestInit) => Response} handler
 * @returns {{ calls: Array<{ url: string, init?: RequestInit }>, restore: () => void }}
 */
function mockFetch(handler) {
  const original = globalThis.fetch;
  /** @type {Array<{ url: string, init?: RequestInit }>} */
  const calls = [];
  globalThis.fetch = /** @type {typeof fetch} */ (async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    return handler(url, init);
  });
  return { calls, restore: () => { globalThis.fetch = original; } };
}

/** @param {string | undefined} token */
function env(token) {
  return {
    MP_ACCESS_TOKEN: token,
    ASSETS: { fetch: async () => new Response(JSON.stringify(CATALOG), { headers: { "Content-Type": "application/json" } }) },
  };
}

/** @param {unknown} body */
function post(body) {
  return new Request("https://nua.pages.dev/api/pago/crear", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });
}

test("crear: sin clave responde 503 y no llama a Mercado Pago", async () => {
  const mock = mockFetch(() => new Response("{}"));
  try {
    const response = await onRequestPost({ request: post({ lines: [{ productId: "p3", variantId: "unica", qty: 1 }] }), env: env(undefined) });
    assert.equal(response.status, 503);
    assert.equal(mock.calls.length, 0);
  } finally {
    mock.restore();
  }
});

test("crear: envía a Mercado Pago el precio del catálogo y devuelve la dirección de pago", async () => {
  const mock = mockFetch((url, init) => {
    assert.equal(url, "https://api.mercadopago.com/checkout/preferences");
    const headers = /** @type {Record<string, string>} */ (init?.headers);
    assert.equal(headers.Authorization, "Bearer TEST-123");
    // La clave de idempotencia es una huella del contenido: repetir la misma petición no abre otro cobro.
    assert.match(headers["X-Idempotency-Key"], /^[0-9a-f]{32}$/);
    const body = JSON.parse(String(init?.body));
    assert.equal(body.items[0].unit_price, 5.9);
    return new Response(JSON.stringify({ id: "pref-1", init_point: "https://www.mercadopago.com.pe/checkout/v1/redirect?pref_id=pref-1" }));
  });
  try {
    const response = await onRequestPost({ request: post({ lines: [{ productId: "p3", variantId: "unica", qty: 2, price: 1 }] }), env: env("TEST-123") });
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.checkoutUrl, "https://www.mercadopago.com.pe/checkout/v1/redirect?pref_id=pref-1");
    assert.equal(data.totalCents, 1180);
    assert.match(data.reference, /^NUA-/);

    // Con el código de la lista del cliente, el cobro usa ese mismo código.
    const withRef = await onRequestPost({ request: post({ reference: "NUA-ABC234", lines: [{ productId: "p3", variantId: "unica", qty: 2 }] }), env: env("TEST-123") });
    assert.equal((await withRef.json()).reference, "NUA-ABC234");
    // Un código con mala forma se ignora (se genera uno).
    const badRef = await onRequestPost({ request: post({ reference: "<script>", lines: [{ productId: "p3", variantId: "unica", qty: 2 }] }), env: env("TEST-123") });
    assert.match((await badRef.json()).reference, /^NUA-[A-Z2-9]{6}$/);
  } finally {
    mock.restore();
  }
});

test("crear: un problema de la lista responde 422 con el motivo", async () => {
  const mock = mockFetch(() => new Response("{}"));
  try {
    const response = await onRequestPost({ request: post({ lines: [{ productId: "p2", variantId: "unica", qty: 1 }] }), env: env("TEST-123") });
    assert.equal(response.status, 422);
    assert.match((await response.json()).error, /agotado/);
    assert.equal(mock.calls.length, 0);
  } finally {
    mock.restore();
  }
});

test("estado: devuelve solo el resumen del pago y valida el número", async () => {
  const mock = mockFetch((url) => {
    assert.equal(url, "https://api.mercadopago.com/v1/payments/987654");
    return new Response(JSON.stringify({
      id: 987654, status: "approved", status_detail: "accredited", transaction_amount: 11.8,
      payment_method_id: "yape", external_reference: "NUA-ABC234", date_approved: "2026-11-29T12:00:00.000-05:00",
      payer: { email: "cliente@correo.pe" },
    }));
  });
  try {
    const bad = await onRequestGet({ request: new Request("https://nua.pages.dev/api/pago/estado?id=12a"), env: env("TEST-123") });
    assert.equal(bad.status, 400);
    // Sin el código del pedido se ve el estado del pago, pero no a qué pedido pertenece.
    const response = await onRequestGet({ request: new Request("https://nua.pages.dev/api/pago/estado?id=987654"), env: env("TEST-123") });
    const data = await response.json();
    assert.deepEqual(data, { id: "987654", status: "approved", statusDetail: "accredited", amountCents: 1180, method: "yape", reference: "", approvedAt: "2026-11-29T12:00:00.000-05:00", currency: "", order: null });
    assert.equal("payer" in data, false);
    const wrong = await (await onRequestGet({ request: new Request("https://nua.pages.dev/api/pago/estado?id=987654&ref=NUA-ZZZ999"), env: env("TEST-123") })).json();
    assert.equal(wrong.reference, "");
    // Quien ya conoce el código (viene en la dirección de regreso de Mercado Pago) lo recibe confirmado.
    const known = await (await onRequestGet({ request: new Request("https://nua.pages.dev/api/pago/estado?id=987654&ref=NUA-ABC234"), env: env("TEST-123") })).json();
    assert.equal(known.reference, "NUA-ABC234");
  } finally {
    mock.restore();
  }
});

/* ------------------------------ Cuerpos pequeños ------------------------------ */

/**
 * Petición POST cuyo cuerpo llega por trozos, sin declarar su tamaño.
 * @param {ReadableStream<Uint8Array>} body
 * @returns {Request}
 */
function streamedRequest(body) {
  // "duplex" es obligatorio al enviar un flujo, y aún no figura en los tipos de RequestInit.
  const init = /** @type {RequestInit} */ (/** @type {unknown} */ ({ method: "POST", body, duplex: "half" }));
  return new Request("https://nua.pages.dev/api/pedidos", init);
}

test("readSmallJson corta lo que supera el máximo, declare o no su tamaño", async () => {
  const encoder = new TextEncoder();
  const post = (/** @type {string} */ body) => new Request("https://nua.pages.dev/api/pedidos", { method: "POST", body });

  assert.deepEqual(await readSmallJson(post('{"a":"ñ"}'), 64), { a: "ñ" });
  assert.equal(await readSmallJson(post("no es JSON"), 64), undefined);
  assert.equal(await readSmallJson(post(""), 64), undefined);
  // El máximo son bytes, no letras: 40 «ñ» ocupan 80 bytes.
  assert.equal(await readSmallJson(post(JSON.stringify("ñ".repeat(40))), 64), undefined);
  assert.equal(await readSmallJson(post(JSON.stringify("n".repeat(40))), 64), "n".repeat(40));

  // Un cuerpo sin fin y sin tamaño declarado: se deja de leer en cuanto se pasa.
  let chunksServed = 0;
  const endless = new ReadableStream({
    pull(controller) {
      chunksServed += 1;
      controller.enqueue(encoder.encode("x".repeat(1024)));
    },
  });
  assert.equal(await readSmallJson(streamedRequest(endless), 4096), undefined);
  assert.ok(chunksServed < 20, `se leyeron ${chunksServed} trozos`);

  // Un carácter partido entre dos trozos (la «ú» ocupa dos bytes) se recompone.
  const bytes = encoder.encode('{"nombre":"Núa"}');
  const split = new ReadableStream({
    start(controller) {
      controller.enqueue(bytes.slice(0, 13));
      controller.enqueue(bytes.slice(13));
      controller.close();
    },
  });
  assert.deepEqual(await readSmallJson(streamedRequest(split), 64), { nombre: "Núa" });
});

/* ---------------------------- Regreso en la tienda ---------------------------- */

test("readPaymentReturn y cleanReturnUrl", () => {
  assert.equal(readPaymentReturn("?q=jabon"), null);
  assert.deepEqual(readPaymentReturn("?pago=aprobado&collection_id=111&payment_id=111&status=approved"), { paymentId: "111", hint: "aprobado", reference: null });
  assert.deepEqual(readPaymentReturn("?pago=rechazado&payment_id=null"), { paymentId: null, hint: "rechazado", reference: null });
  // Mercado Pago devuelve el código del pedido; algo que no tenga su forma se descarta.
  assert.equal(readPaymentReturn("?pago=aprobado&payment_id=111&external_reference=NUA-ABC234")?.reference, "NUA-ABC234");
  assert.equal(readPaymentReturn("?pago=aprobado&payment_id=111&external_reference=%3Cscript%3E")?.reference, null);
  assert.equal(readPaymentReturn("?pago=aprobado&payment_id=111&external_reference=null")?.reference, null);
  assert.equal(
    cleanReturnUrl("https://nua.pages.dev/?pago=aprobado&payment_id=111&preference_id=x&utm=1#/producto/jabon"),
    "https://nua.pages.dev/?utm=1#/producto/jabon",
  );
});

test("el catálogo real se puede cobrar: el servidor pide por cada producto lo mismo que enseña la tienda", (t) => {
  // Esta es la única prueba que lee los datos de la tienda (data/catalogo.json), que cambian cada vez que
  // se publica desde el panel. Por eso no da nada por sentado: vale con cualquier catálogo legítimo, tenga
  // productos ocultos, tipos agotados, precios propios, ofertas vencidas o precio por mayor.
  const raw = JSON.parse(readFileSync(new URL("../data/catalogo.json", import.meta.url), "utf8"));
  const now = new Date();
  // Lo que la tienda tiene a la vista hoy: lo oculto no existe para ella, y las ofertas vencidas ya no cuentan.
  const { products } = parseCatalog(raw, { now, onDiscard: () => {} });

  let checkedLines = 0;
  for (const product of products) {
    if (isSoldOut(product)) {
      continue;
    }
    for (const variant of product.variants) {
      if (!isVariantAvailable(product, variant)) {
        continue;
      }
      // Una unidad, y si el producto tiene precio por mayor y stock para alcanzarlo, también su primer escalón.
      const quantities = [1];
      const firstTier = tiersOf(product)[0];
      if (firstTier !== undefined && firstTier.minQty <= product.stock) {
        quantities.push(firstTier.minQty);
      }
      for (const qty of quantities) {
        const line = { productId: product.id, variantId: variant.id, qty };
        const order = priceOrder(raw, [line], now, { maxPerLine: MAX_PER_LINE_CAP });
        const shown = priceInOrder(product, variant, unitsAtBasePrice(product, [line]));
        assert.equal(order.totalCents, shown * qty, `«${product.name}» (${variant.label}), ${qty} u.: el servidor cobraría otro precio que el de la tienda`);
        assert.deepEqual(order.issues, []);
        checkedLines += 1;
      }
    }
  }

  if (checkedLines === 0) {
    // Un catálogo vacío, todo oculto o todo agotado es un estado normal de una tienda: no hay nada que cobrar.
    t.skip("El catálogo no tiene ahora ningún producto que se pueda pedir.");
  }
});
