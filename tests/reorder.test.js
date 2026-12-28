// @ts-check

/**
 * @file Pruebas de la recompra: recordar los pedidos enviados desde este
 * navegador y ofrecer repetir el último con lo que hoy sí se puede llevar.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { createCatalogRepository } from "../js/domain/catalog-repository.js";
import { PAST_ORDERS_KEPT, parsePastOrders, withSentOrder } from "../js/domain/past-orders.js";
import { alreadyInList, latestReorderOffer, reorderOffer } from "../js/domain/reorder.js";
import { DEFAULT_MAX_PER_LINE } from "../js/data/commerce-rules.js";
import { CATEGORIES, makeProduct } from "./fixtures.js";

/** Máximo de unidades por línea con el que se prueban las operaciones de la lista: el de fábrica. */
const LIMIT = DEFAULT_MAX_PER_LINE;

const soap = makeProduct({ id: "jabon", name: "Jabón", stock: 10, variants: [{ id: "lavanda", label: "Lavanda" }, { id: "avena", label: "Avena" }] });
const towel = makeProduct({ id: "toalla", name: "Toalla", stock: 2 });
const soldOut = makeProduct({ id: "agotado", name: "Agotado", stock: 0 });
const repository = createCatalogRepository([soap, towel, soldOut], CATEGORIES);

/**
 * @param {string} reference
 * @param {number} sentAt
 * @param {Array<[string, string, number]>} lines  [producto, variante, cantidad]
 * @returns {import("../js/domain/past-orders.js").PastOrder}
 */
function past(reference, sentAt, lines) {
  return { reference, sentAt, lines: lines.map(([productId, variantId, qty]) => ({ productId, variantId, qty })) };
}

test("los pedidos enviados se recuerdan del más reciente al más antiguo, sin duplicar un reenvío", () => {
  const first = past("NUA-AAAAAA", 1000, [["jabon", "lavanda", 2]]);
  const second = past("NUA-BBBBBB", 2000, [["toalla", "unica", 1]]);
  let saved = withSentOrder([], first);
  saved = withSentOrder(saved, second);
  assert.deepEqual(saved.map((order) => order.reference), ["NUA-BBBBBB", "NUA-AAAAAA"]);

  // Reenviar la misma lista con el mismo código: no cambia nada (ni siquiera el objeto).
  assert.equal(withSentOrder(saved, { ...second, sentAt: 2500 }), saved);
  // El mismo código con la lista cambiada: sustituye al anterior y pasa al principio.
  const edited = withSentOrder(saved, past("NUA-AAAAAA", 3000, [["jabon", "avena", 1]]));
  assert.deepEqual(edited.map((order) => order.reference), ["NUA-AAAAAA", "NUA-BBBBBB"]);
  assert.deepEqual(edited[0].lines, [{ productId: "jabon", variantId: "avena", qty: 1 }]);
  // Una lista vacía no es un pedido.
  assert.equal(withSentOrder(saved, past("NUA-CCCCCC", 4000, [])), saved);

  // Solo se guardan los últimos.
  let many = /** @type {readonly import("../js/domain/past-orders.js").PastOrder[]} */ ([]);
  for (let index = 0; index < PAST_ORDERS_KEPT + 3; index += 1) {
    many = withSentOrder(many, past(`NUA-${index}`, index, [["jabon", "lavanda", 1]]));
  }
  assert.equal(many.length, PAST_ORDERS_KEPT);
  assert.equal(many[0].reference, `NUA-${PAST_ORDERS_KEPT + 2}`);
});

test("lo guardado en el navegador se lee con tolerancia", () => {
  assert.deepEqual(parsePastOrders(null), []);
  assert.deepEqual(parsePastOrders("x"), []);
  const parsed = parsePastOrders([
    { reference: "NUA-AAAAAA", sentAt: 5, lines: [{ productId: "jabon", variantId: "lavanda", qty: 2, extra: true }, { productId: "x" }, { productId: "y", variantId: "z", qty: 0 }] },
    { reference: 7, sentAt: 5, lines: [] },
    { reference: "NUA-BBBBBB", sentAt: "ayer", lines: [{ productId: "jabon", variantId: "lavanda", qty: 1 }] },
    { reference: "NUA-CCCCCC", sentAt: 9, lines: [{ productId: "x" }] },
    "basura",
  ]);
  assert.deepEqual(parsed, [{ reference: "NUA-AAAAAA", sentAt: 5, lines: [{ productId: "jabon", variantId: "lavanda", qty: 2 }] }]);
});

test("repetir un pedido ofrece lo que hoy se puede llevar y dice lo que falta", () => {
  // Todo disponible.
  const full = reorderOffer(past("NUA-AAAAAA", 1, [["jabon", "lavanda", 2], ["jabon", "avena", 1], ["toalla", "unica", 1]]), repository, LIMIT);
  assert.ok(full !== null);
  assert.equal(full.units, 4);
  assert.equal(full.missingUnits, 0);
  assert.deepEqual(full.products.map((product) => product.id), ["jabon", "toalla"], "cada producto una vez, en el orden del pedido");

  // Un producto agotado, otro que ya no existe y más toallas de las que quedan.
  const partial = reorderOffer(past("NUA-BBBBBB", 1, [["agotado", "unica", 2], ["borrado", "unica", 1], ["toalla", "unica", 5], ["jabon", "lavanda", 1]]), repository, LIMIT);
  assert.ok(partial !== null);
  assert.deepEqual(partial.lines, [{ productId: "toalla", variantId: "unica", qty: 2 }, { productId: "jabon", variantId: "lavanda", qty: 1 }]);
  assert.equal(partial.units, 3);
  assert.equal(partial.missingUnits, 6);

  // Si no queda nada de ese pedido, no hay oferta; se prueba con el anterior.
  const nothing = past("NUA-CCCCCC", 3, [["agotado", "unica", 1]]);
  assert.equal(reorderOffer(nothing, repository, LIMIT), null);
  const offer = latestReorderOffer([nothing, past("NUA-DDDDDD", 2, [["jabon", "avena", 1]])], repository, LIMIT);
  assert.equal(offer?.order.reference, "NUA-DDDDDD");
  assert.equal(latestReorderOffer([], repository, LIMIT), null);
  assert.equal(latestReorderOffer([nothing], repository, LIMIT), null);
});

test("no se ofrece repetir lo que la lista ya lleva", () => {
  const offered = [{ productId: "jabon", variantId: "lavanda", qty: 2 }, { productId: "toalla", variantId: "unica", qty: 1 }];
  assert.equal(alreadyInList([], offered), false);
  assert.equal(alreadyInList([{ productId: "jabon", variantId: "lavanda", qty: 2 }], offered), false);
  assert.equal(alreadyInList([{ productId: "jabon", variantId: "lavanda", qty: 1 }, { productId: "toalla", variantId: "unica", qty: 1 }], offered), false);
  assert.equal(alreadyInList([{ productId: "jabon", variantId: "avena", qty: 5 }, { productId: "toalla", variantId: "unica", qty: 1 }], offered), false, "otra variante no cuenta");
  assert.equal(alreadyInList([{ productId: "toalla", variantId: "unica", qty: 3 }, { productId: "jabon", variantId: "lavanda", qty: 2 }], offered), true);
});

test("cada forma de enviar un pedido lo deja anotado para repetirlo", () => {
  /** @param {string} path */
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const drawer = read("js/ui/cart-drawer.js");
  assert.equal((drawer.match(/ctx\.actions\.recordSentOrder\(referenceForList\(cart\)\);/g) ?? []).length, 2, "WhatsApp y Yape");
  assert.ok(read("js/ui/payment-result.js").includes("ctx.actions.recordSentOrder(payment.reference);"), "pago en línea confirmado");
  // Se guarda con el resto de lo que recuerda el navegador.
  assert.ok(read("js/state/persistence.js").includes("writeStored(STORAGE_KEYS.pastOrders, pastOrders)"));
  // Y las dos secciones que dependen del cliente van detrás de «Cómo comprar»: al aparecer no empujan nada.
  const page = read("index.html");
  assert.ok(page.indexOf("data-how-to-buy") < page.indexOf("data-reorder"));
  assert.ok(page.indexOf("data-reorder") < page.indexOf("data-recent"));
});

test("«Lo más pedido» sale de los pedidos reales: pagados o entregados, recientes y de más de un cliente", async () => {
  const { POPULAR_LIMIT, popularProductIds } = await import("../js/admin/stats/popular-products.js");
  const now = new Date("2026-12-10T12:00:00.000Z");
  const catalogIds = new Set(["p001", "p002", "p003", "p004"]);
  /**
   * @param {import("../js/domain/order-status.js").OrderStatus} status
   * @param {Array<[string, number]>} lines
   * @param {string} [createdAt]
   */
  const order = (status, lines, createdAt = "2026-12-01T10:00:00.000Z") => ({ status, createdAt, items: lines.map(([id, quantity]) => ({ id, quantity })) });

  const orders = [
    order("entregado", [["p001:lavanda", 1], ["p001:avena", 1], ["p002:unica", 1]]),
    order("pagado", [["p001:lavanda", 1], ["p003:unica", 9]]),
    order("pagado", [["p002:unica", 4]]),
    order("entregado", [["p001:unica", 1]]),
    // No cuentan: sin pagar, cancelado, antiguo o de un producto que ya no existe.
    order("nuevo", [["p003:unica", 1]]),
    order("cancelado", [["p003:unica", 1]]),
    order("entregado", [["p003:unica", 1]], "2026-06-01T10:00:00.000Z"),
    order("entregado", [["p999:unica", 1]]),
    order("pagado", [["p999:unica", 1]]),
  ];
  // p001 lo llevaron 3 pedidos; p002, 2. p003 solo uno (aunque fueran 9 unidades): no entra.
  assert.deepEqual(popularProductIds(orders, catalogIds, now), ["p001", "p002"]);
  // A igualdad de pedidos manda quién sumó más unidades; a igualdad de todo, el id (lista estable).
  const tie = [order("pagado", [["p004:u", 1]]), order("pagado", [["p004:u", 1]]), order("pagado", [["p003:u", 1]]), order("pagado", [["p003:u", 3]])];
  assert.deepEqual(popularProductIds(tie, catalogIds, now), ["p003", "p004"]);
  const even = [order("pagado", [["p004:u", 1], ["p002:u", 1]]), order("pagado", [["p004:u", 1], ["p002:u", 1]])];
  assert.deepEqual(popularProductIds(even, catalogIds, now), ["p002", "p004"]);
  assert.deepEqual(popularProductIds([], catalogIds, now), []);
  assert.ok(POPULAR_LIMIT >= 8);
});

test("el catálogo lleva «popular» solo si hay datos, y la tienda muestra la fila con tres productos o más", async () => {
  const { serializeCatalog } = await import("../js/admin/catalog-serializer.js");
  const { parseCatalog } = await import("../js/data/catalog-loader.js");
  const { popularPhotoLoading, popularRow } = await import("../js/domain/storefront.js");
  const { createAdminState } = await import("../js/admin/admin-state.js");
  const { DEFAULT_SETTINGS } = await import("../js/data/store-settings.js");
  const { readCatalog } = await import("../server/catalog-view.js");
  const { buildCategoryPage, buildHomePage } = await import("../server/store-page.js");

  const products = [
    makeProduct({ id: "p001", slug: "uno", name: "Uno", images: ["assets/productos/uno/a.webp"], thumbnail: "assets/productos/uno/a-min.webp" }),
    makeProduct({ id: "p002", slug: "dos", name: "Dos", stock: 0 }),
    makeProduct({ id: "p003", slug: "tres", name: "Tres" }),
    makeProduct({ id: "p004", slug: "cuatro", name: "Cuatro" }),
    makeProduct({ id: "p005", slug: "cinco", name: "Cinco" }),
  ];

  // Sin datos, el archivo es el de siempre (publicar no genera cambios).
  assert.equal(serializeCatalog(products, CATEGORIES), serializeCatalog(products, CATEGORIES, new Map(), []));
  assert.equal(serializeCatalog(products, CATEGORIES).includes("popular"), false);
  // Con datos: en orden, y sin los productos que ya no existen.
  const text = serializeCatalog(products, CATEGORIES, new Map(), ["p003", "borrado", "p001", "p002", "p005"]);
  assert.deepEqual(JSON.parse(text).popular, ["p003", "p001", "p002", "p005"]);

  // La tienda lo lee con tolerancia: ids desconocidos o repetidos se descartan.
  const catalog = parseCatalog(JSON.parse(text));
  assert.deepEqual(catalog.popular, ["p003", "p001", "p002", "p005"]);
  assert.deepEqual(parseCatalog({ ...JSON.parse(text), popular: ["p001", "p001", "nada", 7] }).popular, ["p001"]);
  assert.deepEqual(parseCatalog({ ...JSON.parse(text), popular: "p001" }).popular, []);

  // La fila: sin agotados, y solo si quedan tres o más.
  const repository = createCatalogRepository(catalog.products, catalog.categories, catalog.popular);
  assert.deepEqual(popularRow(repository).map((product) => product.id), ["p003", "p001", "p005"]);
  assert.deepEqual(popularRow(createCatalogRepository(catalog.products, catalog.categories, ["p003", "p001", "p002"])), []);
  assert.deepEqual(popularRow(createCatalogRepository(catalog.products, catalog.categories)), []);
  assert.equal(popularPhotoLoading(0, true), "eager");
  assert.equal(popularPhotoLoading(3, true), "lazy");
  assert.equal(popularPhotoLoading(0, false), "lazy");

  // El servidor la escribe en la portada (visible) y la deja oculta cuando no hay datos.
  const template = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const view = readCatalog(JSON.parse(text), new Date("2026-12-10T12:00:00Z"));
  const home = buildHomePage(template, view, "https://nua.pages.dev", {});
  assert.match(home, /<div class="popular" data-popular>/);
  assert.match(home, /data-popular-list><li class="mini-card"><a class="mini-card__link" href="\/p\/tres" data-slug="tres"><span class="mini-card__media" data-photo-frame=""><img class="product-img" [^>]*loading="eager"[^>]*><\/span><span class="mini-card__name">Tres<\/span>/);
  assert.equal((home.match(/<li class="mini-card">/g) ?? []).length, 3);
  assert.equal(home.includes("<!--ssr:popular-->"), false);
  const withoutData = buildHomePage(template, readCatalog(JSON.parse(serializeCatalog(products, CATEGORIES))), "https://nua.pages.dev", {});
  assert.match(withoutData, /<div class="popular" data-popular hidden>/);
  assert.equal(withoutData.includes('<li class="mini-card">'), false);
  // En una página filtrada va oculta con el escaparate y no adelanta sus fotos.
  const category = /** @type {string} */ (buildCategoryPage(template, view, "cocina", "https://nua.pages.dev"));
  assert.equal(/data-popular-list>.*?<img class="product-img" [^>]*loading="eager"/s.test(category.slice(category.indexOf("data-popular-list"), category.indexOf("showcase-title"))), false);

  // El panel: la lista calculada no es un «cambio sin publicar», pero viaja con el catálogo.
  const admin = createAdminState({ categories: CATEGORIES, products, popular: ["p003"] }, structuredClone(DEFAULT_SETTINGS));
  assert.deepEqual(admin.store.getState().popular, ["p003"]);
  const before = admin.store.getState();
  admin.setPopular(["p003"]);
  assert.equal(admin.store.getState(), before, "la misma lista no toca el estado");
  admin.setPopular(["p001", "p003"]);
  assert.deepEqual(admin.store.getState().popular, ["p001", "p003"]);
  assert.equal(admin.store.getState().dirty, false);
});
