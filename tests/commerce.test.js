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
import { DEFAULT_MAX_PER_LINE } from "../js/data/commerce-rules.js";
import { CATEGORIES, PRODUCTS, makeProduct } from "./fixtures.js";

/** Máximo de unidades por línea con el que se prueban las operaciones de la lista: el de fábrica. */
const LIMIT = DEFAULT_MAX_PER_LINE;

const repository = createCatalogRepository(PRODUCTS, CATEGORIES);

/** @param {string} id */
function product(id) {
  const found = repository.byId.get(id);
  assert.ok(found !== undefined, `falta ${id}`);
  return found;
}

/* ---------------------------- Carrito ---------------------------- */

test("añadir el mismo producto y variante suma en la misma línea", () => {
  let cart = addToCart([], product("sarten"), "unica", 1, LIMIT);
  cart = addToCart(cart, product("sarten"), "unica", 2, LIMIT);
  assert.equal(cart.length, 1);
  assert.equal(countItems(cart), 3);
});

test("otra talla es otra línea", () => {
  let cart = addToCart([], product("vestido"), "s", 1, LIMIT);
  cart = addToCart(cart, product("vestido"), "m", 1, LIMIT);
  assert.equal(cart.length, 2);
});

test("la cantidad nunca supera el stock ni el máximo por línea", () => {
  const scarce = makeProduct({ id: "escaso", stock: 3 });
  assert.equal(addToCart([], scarce, "unica", 10, LIMIT)[0].qty, 3);

  const plenty = makeProduct({ id: "mucho", stock: 500 });
  assert.equal(addToCart([], plenty, "unica", 999, LIMIT)[0].qty, DEFAULT_MAX_PER_LINE);
  // El máximo lo fija la tienda: con otro, la misma lista admite otra cantidad.
  assert.equal(addToCart([], plenty, "unica", 999, 48)[0].qty, 48);
  assert.equal(addToCart([], plenty, "unica", 999, 500)[0].qty, plenty.stock);
});

test("el stock es del producto: se reparte entre sus variantes", () => {
  const soap = makeProduct({ id: "jabon", stock: 5, variantName: "Aroma", variants: [{ id: "coco", label: "Coco" }, { id: "lavanda", label: "Lavanda" }] });
  let cart = addToCart([], soap, "coco", 3, LIMIT);
  assert.equal(maxQtyForLine(cart, soap, "lavanda", LIMIT), 2, "quedan 2 para el otro aroma");
  cart = addToCart(cart, soap, "lavanda", 4, LIMIT);
  assert.deepEqual(cart.map((line) => line.qty), [3, 2]);
  // Ya no cabe ninguna más, en ninguna variante.
  assert.equal(countItems(addToCart(cart, soap, "coco", 1, LIMIT)), 5);
  assert.equal(countItems(addToCart(cart, soap, "lavanda", 1, LIMIT)), 5);
  // Al subir la cantidad de una línea tampoco se pasa del stock total.
  assert.equal(maxQtyForLine(cart, soap, "coco", LIMIT), 3);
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
  ], repo, LIMIT);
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
  const actions = createActions(store, repo, LIMIT);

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

test("acciones: una lista compartida se suma al final o sustituye a la propia, siempre ajustada al catálogo", () => {
  const soap = makeProduct({ id: "jabon", stock: 6, variantName: "Aroma", variants: [{ id: "coco", label: "Coco" }, { id: "menta", label: "Menta" }] });
  const comb = makeProduct({ id: "peine", stock: 9 });
  const gone = makeProduct({ id: "agotado", stock: 0 });
  const repo = createCatalogRepository([soap, comb, gone], CATEGORIES);
  const store = createStore(/** @type {any} */ ({ cart: [] }));
  const actions = createActions(store, repo, LIMIT);
  const shared = [
    { productId: "jabon", variantId: "coco", qty: 3 },
    { productId: "peine", variantId: "unica", qty: 2 },
    { productId: "agotado", variantId: "unica", qty: 1 },
    { productId: "fantasma", variantId: "unica", qty: 4 },
  ];

  // Sumar: lo propio queda primero, lo nuevo al final y lo repetido suma sin pasar del stock (6 entre los dos aromas).
  actions.addToCart(soap, "menta", 2);
  actions.addToCart(soap, "coco", 2);
  const own = store.getState().cart;
  actions.addLines(shared);
  assert.deepEqual(store.getState().cart, [
    { productId: "jabon", variantId: "menta", qty: 2 },
    { productId: "jabon", variantId: "coco", qty: 4 },
    { productId: "peine", variantId: "unica", qty: 2 },
  ]);

  // Sustituir: queda solo lo del enlace que hoy se puede llevar.
  actions.replaceCart(shared);
  assert.deepEqual(store.getState().cart, [
    { productId: "jabon", variantId: "coco", qty: 3 },
    { productId: "peine", variantId: "unica", qty: 2 },
  ]);

  // «Deshacer» es sustituir por la lista de antes: vuelve tal cual.
  actions.replaceCart(own);
  assert.deepEqual(store.getState().cart, own);
});

test("un producto agotado no entra al carrito", () => {
  assert.deepEqual(addToCart([], product("microondas"), "unica", 1, LIMIT), []);
});

test("cantidad 0 elimina la línea; removeLine también", () => {
  const cart = addToCart([], product("olla"), "unica", 2, LIMIT);
  const key = lineKey("olla", "unica");
  assert.deepEqual(setLineQty(cart, key, 0, 10), []);
  assert.deepEqual(removeLine(cart, key), []);
  // Sin cupo (máximo 0), la línea también se quita: nunca queda una línea con 0 unidades.
  assert.deepEqual(setLineQty(cart, key, 3, 0), []);
  assert.deepEqual(setLineQty(cart, key, 5, 3), [{ productId: "olla", variantId: "unica", qty: 3 }]);
});

test("las operaciones no modifican el carrito original (inmutabilidad)", () => {
  const cart = Object.freeze(addToCart([], product("olla"), "unica", 1, LIMIT));
  addToCart(cart, product("olla"), "unica", 1, LIMIT);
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
  assert.match(text, /• 1 × Vestido de lino \(M\): S\/\s?139\.90/);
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
  const emptyPurchase = { area: "", shipping: "", pickup: "", hours: "", payment: "" };
  assert.deepEqual(parsed, { whatsapp: "51999888777", yape: { number: "999888777", holder: "Ana", qr: "assets/img/q.webp" }, pagos: { mercadoPago: false }, purchase: emptyPurchase, stock: { auto: false, since: null }, legal: { businessName: "", ruc: "", address: "", email: "" }, quote: { validityDays: 7, terms: "" }, site: { url: "", googleVerification: "" }, home: { ...settings.DEFAULT_SETTINGS.home }, limits: { maxPerLine: 20 } });

  // Datos de compra: texto libre en una línea, recortado; lo que no sea texto queda vacío.
  const purchase = settings.parseSettings({ purchase: { area: "  Lima   Metropolitana ", shipping: "De 24 a 48 horas.\nDesde S/ 8.", pickup: 5, payment: "x".repeat(400) } }).purchase;
  assert.equal(purchase.area, "Lima Metropolitana");
  assert.equal(purchase.shipping, "De 24 a 48 horas. Desde S/ 8.");
  assert.equal(purchase.pickup, "");
  assert.equal(purchase.hours, "");
  assert.equal(purchase.payment.length, settings.PURCHASE_TEXT_MAX);
  assert.deepEqual(settings.parseSettings({ purchase: "mal" }).purchase, emptyPurchase);

  assert.deepEqual(settings.validateSettings(settings.parseSettings(null)), []);
  const emptyLegal = { businessName: "", ruc: "", address: "", email: "" };
  const bad = settings.validateSettings({ whatsapp: "123", yape: { number: "12345", holder: " ", qr: null }, pagos: { mercadoPago: false }, legal: { ...emptyLegal, ruc: "123", email: "x" }, quote: { validityDays: 0, terms: "" }, home: { heading: " ", highlight: "", lead: "", seoTitle: "" }, limits: { maxPerLine: 0 } });
  assert.equal(bad.length, 9);
  assert.deepEqual(settings.parseSettings({ quote: { validityDays: 90, terms: " Precios incluyen IGV.\r\n" } }).quote, { validityDays: 60, terms: "Precios incluyen IGV." });
  const legal = settings.parseSettings({ legal: { businessName: "  Joel   Pasapera ", ruc: "10-1234567-89", address: "Lima", email: "A@B.PE" } }).legal;
  assert.deepEqual(legal, { businessName: "Joel Pasapera", ruc: "10123456789", address: "Lima", email: "a@b.pe" });
  assert.deepEqual(settings.missingLegalData(emptyLegal), ["razón social", "RUC", "dirección", "correo para reclamos"]);
  assert.deepEqual(settings.missingLegalData(legal), []);
  assert.deepEqual(settings.parseSettings(JSON.parse(settings.serializeSettings(parsed))), parsed);
});

test("dirección principal y código de Google: se guardan limpios, o no se guardan", async () => {
  const { normalizeGoogleVerification, normalizeSiteUrl, parseSettings } = await import("../js/data/store-settings.js");

  // La dirección queda como sitio: con https, sin ruta ni barra final.
  assert.equal(normalizeSiteUrl("nua.pe"), "https://nua.pe");
  assert.equal(normalizeSiteUrl("http://nua.pe/"), "https://nua.pe");
  assert.equal(normalizeSiteUrl("  https://www.nua.pe/tienda?x=1  "), "https://www.nua.pe");
  // Lo que no es la dirección de un sitio público no se guarda.
  for (const wrong of ["", "localhost", "ftp://nua.pe", "https://ana:clave@nua.pe", "no es una dirección", "javascript:alert(1)"]) {
    assert.equal(normalizeSiteUrl(wrong), "", wrong);
  }

  // El código de Google: suelto o dentro de la etiqueta que se copia de Search Console.
  const code = "AbC123_def-456ghiJKL789mnoPQR012stuVWX345yz";
  assert.equal(normalizeGoogleVerification(code), code);
  assert.equal(normalizeGoogleVerification(`<meta name="google-site-verification" content="${code}" />`), code);
  assert.equal(normalizeGoogleVerification(`  <meta name='google-site-verification' content='${code}'>  `), code);
  // Nada que no tenga forma de código llega a la página.
  for (const wrong of ["", "corto", "<script>alert(1)</script>", 'content="x" onload="y"', `${code}"><script>`]) {
    assert.equal(normalizeGoogleVerification(wrong), "", wrong);
  }

  assert.deepEqual(parseSettings({ site: { url: "nua.pe/", googleVerification: `<meta content="${code}">` } }).site, { url: "https://nua.pe", googleVerification: code });
  assert.deepEqual(parseSettings({ site: { url: 5, googleVerification: null } }).site, { url: "", googleVerification: "" });
  assert.deepEqual(parseSettings({ site: "mal" }).site, { url: "", googleVerification: "" });
});

test("«Cómo comprar»: tres pasos siempre, y solo los datos de entrega y pago que la tienda escribió", async () => {
  const { DEFAULT_SETTINGS, parseSettings } = await import("../js/data/store-settings.js");
  const { DELIVERY_DETAILS, ORDER_DETAILS, purchaseDetails, purchaseSteps } = await import("../js/domain/purchase-info.js");
  const { howToBuyHtml, purchaseNotesHtml } = await import("../server/store-markup.js");
  const { buildCategoryPage, buildHomePage, buildProductPage } = await import("../server/store-page.js");
  const { readCatalog } = await import("../server/catalog-view.js");
  const { readFileSync } = await import("node:fs");

  // Los pasos no dependen de lo que escriba la tienda; el segundo menciona el pago en línea solo si está activo.
  const steps = purchaseSteps(DEFAULT_SETTINGS);
  assert.deepEqual(steps.map((step) => step.title), ["Arma tu lista", "Envíanos el pedido", "Coordinamos la entrega"]);
  assert.match(steps[1].text, /págalo antes con Yape\.$/);
  const online = parseSettings({ pagos: { mercadoPago: true } });
  assert.match(purchaseSteps(online)[1].text, /págalo antes en línea con tarjeta o Yape\.$/);

  // Sin datos escritos no se inventa nada.
  assert.deepEqual(purchaseDetails(DEFAULT_SETTINGS.purchase), []);
  assert.equal(purchaseNotesHtml([]), "");
  const bare = howToBuyHtml(DEFAULT_SETTINGS);
  assert.match(bare, /^<div class="how-to-buy__steps-block"><h2 class="how-to-buy__title" id="how-to-buy-title">Cómo comprar<\/h2><ol class="how-to-buy__steps">/);
  assert.equal((bare.match(/class="how-to-buy__step"/g) ?? []).length, 3);
  assert.equal(bare.includes("how-to-buy__details"), false);

  // Con datos: salen en orden, los vacíos se saltan y cada sitio enseña los que le tocan.
  const store = parseSettings({
    purchase: { payment: "Yape, Plin o efectivo.", area: "Lima Metropolitana", hours: "Lunes a sábado, de 9 a 7.", shipping: "24 a 48 h <desde S/ 8>" },
  });
  assert.deepEqual(purchaseDetails(store.purchase).map((detail) => detail.id), ["area", "shipping", "hours", "payment"]);
  assert.deepEqual(purchaseDetails(store.purchase, DELIVERY_DETAILS).map((detail) => detail.label), ["Zona de entrega", "Plazo y costo del envío"]);
  assert.deepEqual(purchaseDetails(store.purchase, ORDER_DETAILS).map((detail) => detail.id), ["area", "shipping", "payment"]);

  const full = howToBuyHtml(store);
  assert.match(full, /<div class="how-to-buy__details"><h3 class="how-to-buy__title">Entregas y pagos<\/h3><dl class="purchase-notes">/);
  assert.match(full, /<div class="purchase-notes__row"><dt class="purchase-notes__label mono">Zona de entrega<\/dt><dd class="purchase-notes__text">Lima Metropolitana<\/dd><\/div>/);
  assert.match(full, /24 a 48 h &lt;desde S\/ 8&gt;/, "lo que escribe la tienda no puede romper el HTML");
  assert.equal(full.includes("Recojo"), false);

  // Las tres páginas de la tienda lo traen ya escrito, en su sitio, y la marca se consume.
  const template = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const common = { brand: "Núa", category: "jabones", rating: 0, reviews: 0, createdAt: "2026-06-01", tags: [], description: "Hecho a mano." };
  const view = readCatalog({
    categories: [{ id: "jabones", name: "Jabones" }],
    products: [{ ...common, id: "p001", slug: "jabon", name: "Jabón", price: 1290, stock: 9, images: ["assets/productos/jabon/a.webp"] }],
  }, new Date("2026-11-30T12:00:00Z"));
  const origin = "https://nua.pages.dev";
  const pages = [
    buildHomePage(template, view, origin, {}, store),
    /** @type {string} */ (buildCategoryPage(template, view, "jabones", origin, store)),
    /** @type {string} */ (buildProductPage(template, view, "jabon", origin, store)),
  ];
  for (const page of pages) {
    assert.match(page, /<div class="how-to-buy__inner container" data-how-to-buy-content><div class="how-to-buy__steps-block">/);
    assert.match(page, /Lima Metropolitana<\/dd>/);
    assert.equal(page.includes("<!--ssr:how-to-buy-->"), false);
  }
  // Sin datos de la tienda (o con una plantilla antigua, sin la marca) la página sale igualmente.
  assert.match(buildHomePage(template, view, origin, {}), /how-to-buy__steps/);
  assert.match(buildHomePage(template.replace("<!--ssr:how-to-buy-->", ""), view, origin, {}, store), /<title>/);

  // El navegador crea las mismas piezas con las mismas clases (js/ui/how-to-buy.js).
  const client = readFileSync(new URL("../js/ui/how-to-buy.js", import.meta.url), "utf8");
  for (const className of ["how-to-buy__steps-block", "how-to-buy__title", "how-to-buy__steps", "how-to-buy__step", "how-to-buy__step-title", "how-to-buy__step-text", "how-to-buy__details"]) {
    assert.ok(client.includes(`"${className}"`), className);
    assert.ok(full.includes(`class="${className}"`), className);
  }
});

test("texto de la portada: se lee limpio, con largo máximo, y lo imprescindible nunca queda vacío", async () => {
  const settings = await import("../js/data/store-settings.js");
  const { HOME_DESCRIPTION, HOME_TITLE, clipText, homeDescription, homeTitle } = await import("../js/domain/seo-text.js");
  const factory = settings.DEFAULT_SETTINGS.home;

  // Un tienda.json anterior a esta opción no trae el grupo: la portada conserva su texto de fábrica.
  assert.deepEqual(settings.parseSettings({ whatsapp: "999888777" }).home, factory);
  assert.deepEqual(settings.parseSettings({ home: "mal" }).home, factory);

  // Lo que escribe la tienda: una línea, sin espacios de sobra.
  const own = settings.parseSettings({ home: { heading: "  Todo para   tu aseo, ", highlight: " al por mayor ", lead: "Shampoo, jabones y afeitado\nde las marcas de siempre.", seoTitle: " Núa · Aseo al por mayor en Lima " } }).home;
  assert.deepEqual(own, { heading: "Todo para tu aseo,", highlight: "al por mayor", lead: "Shampoo, jabones y afeitado de las marcas de siempre.", seoTitle: "Núa · Aseo al por mayor en Lima" });

  // La frase subrayada se puede quitar; el titular y la presentación, no: si faltan, valen los de fábrica.
  const bare = settings.parseSettings({ home: { heading: "", highlight: "", lead: "   " } }).home;
  assert.deepEqual(bare, { heading: factory.heading, highlight: "", lead: factory.lead, seoTitle: "" });
  // Un grupo que no trae la frase subrayada (escrito a mano) conserva la de fábrica.
  assert.equal(settings.parseSettings({ home: { heading: "Hola" } }).home.highlight, factory.highlight);

  // Cada texto tiene su largo máximo.
  const long = settings.parseSettings({ home: { heading: "a".repeat(200), highlight: "b".repeat(200), lead: "c".repeat(500), seoTitle: "d".repeat(200) } }).home;
  assert.deepEqual([long.heading.length, long.highlight.length, long.lead.length, long.seoTitle.length], [settings.HOME_HEADING_MAX, settings.HOME_HIGHLIGHT_MAX, settings.HOME_LEAD_MAX, settings.HOME_SEO_TITLE_MAX]);

  // Ida y vuelta por el archivo.
  const saved = settings.parseSettings(JSON.parse(settings.serializeSettings({ ...settings.DEFAULT_SETTINGS, home: own })));
  assert.deepEqual(saved.home, own);

  // Título y descripción para Google: los de fábrica mientras no se escriban otros.
  assert.equal(homeTitle(factory), HOME_TITLE);
  assert.equal(homeDescription(factory), HOME_DESCRIPTION);
  assert.equal(homeTitle(own), "Núa · Aseo al por mayor en Lima");
  assert.equal(homeDescription(own), "Shampoo, jabones y afeitado de las marcas de siempre.");
  // Una presentación larga se recorta sin partir palabras, con puntos suspensivos.
  const wordy = { ...own, lead: "Shampoo, jabones, desodorantes y afeitado de las marcas de siempre, al por mayor y al por menor, con entrega en toda Lima Metropolitana y pago con Yape, Plin o efectivo al recibir tu pedido." };
  const description = homeDescription(wordy);
  assert.ok(description.length <= 160, String(description.length));
  assert.ok(description.endsWith("…"));
  assert.ok(wordy.lead.startsWith(description.slice(0, -1)));
  assert.doesNotMatch(description, /[\s,]…$/);
  assert.equal(clipText("corto", 160), "corto");
});

test("máximo de unidades por línea: lo fija la tienda y lo aplican igual la lista y el servidor", async () => {
  const settings = await import("../js/data/store-settings.js");
  const { MAX_PER_LINE_CAP } = await import("../js/data/commerce-rules.js");
  const { OrderError, priceOrder } = await import("../server/checkout.js");
  const { maxQtyFor } = await import("../js/domain/cart.js");

  // Lectura: un entero entre 1 y el tope; cualquier otra cosa deja el de fábrica.
  assert.equal(settings.parseSettings({}).limits.maxPerLine, DEFAULT_MAX_PER_LINE);
  assert.equal(settings.parseSettings({ limits: { maxPerLine: 48 } }).limits.maxPerLine, 48);
  assert.equal(settings.parseSettings({ limits: { maxPerLine: MAX_PER_LINE_CAP } }).limits.maxPerLine, MAX_PER_LINE_CAP);
  for (const wrong of [0, -5, 2.5, MAX_PER_LINE_CAP + 1, "48", null, Number.NaN]) {
    assert.equal(settings.parseSettings({ limits: { maxPerLine: wrong } }).limits.maxPerLine, DEFAULT_MAX_PER_LINE, String(wrong));
  }
  assert.equal(settings.parseSettings({ limits: "mal" }).limits.maxPerLine, DEFAULT_MAX_PER_LINE);
  // Ida y vuelta por el archivo.
  const saved = settings.parseSettings(JSON.parse(settings.serializeSettings({ ...settings.DEFAULT_SETTINGS, limits: { maxPerLine: 120 } })));
  assert.equal(saved.limits.maxPerLine, 120);
  // El panel no deja guardar un valor fuera de rango.
  const issues = settings.validateSettings({ ...settings.DEFAULT_SETTINGS, limits: { maxPerLine: 20000 } });
  assert.deepEqual(issues, [`El máximo de unidades por producto debe ser un número entero entre 1 y ${MAX_PER_LINE_CAP}.`]);

  // La lista: con el máximo de la tienda, una línea admite hasta ahí (o hasta el stock, lo que llegue antes).
  const plenty = makeProduct({ id: "mucho", stock: 500 });
  const scarce = makeProduct({ id: "poco", stock: 30 });
  assert.equal(maxQtyFor(plenty, 20), 20);
  assert.equal(maxQtyFor(plenty, 144), 144);
  assert.equal(maxQtyFor(scarce, 144), 30);
  const repo = createCatalogRepository([plenty, scarce], CATEGORIES);
  const kept = normalizeCart([{ productId: "mucho", variantId: "unica", qty: 100 }, { productId: "poco", variantId: "unica", qty: 100 }], repo, 144);
  assert.deepEqual(kept.map((line) => line.qty), [100, 30]);
  // Si la tienda baja el máximo, una lista guardada con más se recorta al cargarla.
  assert.deepEqual(normalizeCart(kept, repo, 12).map((line) => line.qty), [12, 12]);

  // El servidor: acepta lo mismo que la tienda deja armar, ni una unidad más.
  const catalog = { products: [{ id: "mucho", name: "Jabón", price: 500, stock: 500 }] };
  const line = (/** @type {number} */ qty) => [{ productId: "mucho", variantId: "unica", qty }];
  assert.equal(priceOrder(catalog, line(100), new Date(), { maxPerLine: 144 }).totalCents, 50000);
  assert.throws(() => priceOrder(catalog, line(145), new Date(), { maxPerLine: 144 }), (error) => error instanceof OrderError && error.message === "La cantidad de «Jabón» debe estar entre 1 y 144.");
  // Sin el dato de la tienda (una llamada antigua), el de fábrica.
  assert.throws(() => priceOrder(catalog, line(21)), (error) => error instanceof OrderError && error.message === "La cantidad de «Jabón» debe estar entre 1 y 20.");
  // Dos líneas del mismo producto se suman antes de comparar.
  const twice = [...line(80), ...line(80)];
  assert.throws(() => priceOrder(catalog, twice, new Date(), { maxPerLine: 144 }), OrderError);
});
