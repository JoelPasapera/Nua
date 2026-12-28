/**
 * @file Pruebas de la regla de precio (js/domain/line-price.js) y de la
 * disponibilidad por variante (js/domain/availability.js), en la tienda y en el
 * servidor: las dos mitades deben dar siempre la misma cifra.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { parseCatalog } from "../js/data/catalog-loader.js";
import { isSoldOut, isVariantAvailable } from "../js/domain/availability.js";
import { addPicksToCart, maxQtyForLine, normalizeCart, resolveCart, roomForPicks, unitsInLine } from "../js/domain/cart.js";
import { createCatalogRepository } from "../js/domain/catalog-repository.js";
import { DEFAULT_QUERY, runQuery } from "../js/domain/catalog-query.js";
import {
  hasOwnPrices,
  isOnSale,
  listPrice,
  nextTier,
  priceInOrder,
  reachedTier,
  readOwnPrice,
  readPriceTiers,
  readWholesale,
  shownDiscount,
  shownPrice,
  shownPriceText,
  unitPrice,
  unitsAtBasePrice,
  variantCompareAt,
  wholesaleIssue,
  wholesaleOffer,
  wholesaleSteps,
  wholesaleTeaser,
} from "../js/domain/line-price.js";
import { wholesaleHint } from "../js/ui/components/wholesale-table.js";
import { summarizeList } from "../js/domain/order-list.js";
import { buildQuote } from "../js/domain/quote.js";
import { productTitle } from "../js/domain/seo-text.js";
import { cardButton, cardBadges, cardWholesaleNote } from "../js/domain/storefront.js";
import { DEFAULT_SETTINGS } from "../js/data/store-settings.js";
import { formatMoney, soles } from "../js/lib/format.js";
import { OrderError, priceOrder } from "../server/checkout.js";
import { productStructuredData, shareDescription } from "../server/product-page.js";
import { productCardHtml } from "../server/store-markup.js";
import { DEFAULT_MAX_PER_LINE } from "../js/data/commerce-rules.js";
import { CATEGORIES, makeProduct } from "./fixtures.js";

/** Máximo de unidades por línea con el que se prueban las operaciones de la lista: el de fábrica. */
const LIMIT = DEFAULT_MAX_PER_LINE;

/** Shampoo con tres tipos al mismo precio (S/ 17) y una presentación chica más barata. */
const SHAMPOO = makeProduct({
  id: "shampoo",
  name: "Shampoo",
  price: 1700,
  stock: 100,
  variantName: "Tipo",
  variants: [
    { id: "hidratacion", label: "Hidratación" },
    { id: "men", label: "Men" },
    { id: "mentol", label: "Mentol", soldOut: true },
    { id: "chico", label: "Manzana 180 ml", price: 1000 },
  ],
  wholesale: [{ minQty: 6, price: 1600 }, { minQty: 12, price: 1500 }],
});

const SOAP = makeProduct({ id: "jabon", name: "Jabón", price: 500, stock: 30 });

const REPOSITORY = createCatalogRepository([SHAMPOO, SOAP], CATEGORIES);

/**
 * Texto con espacios normales: los importes llevan un espacio de no separación («S/ 16.00»).
 * @param {string} text
 * @returns {string}
 */
function norm(text) {
  return text.replace(/\u00a0/g, " ");
}

/** Buscador que no filtra: estas pruebas no buscan por texto. */
const NO_SEARCH = { search: () => null };

/* ---------------------------- La regla ---------------------------- */

test("precio de una unidad: propio de la variante, del producto o por mayor", () => {
  const tiers = [{ minQty: 6, price: 1600 }, { minQty: 12, price: 1500 }];

  // Sin precio propio ni escalón alcanzado: el del producto.
  assert.equal(unitPrice(1700, undefined, tiers, 5), 1700);
  // Escalones: el más alto que alcancen las unidades.
  assert.equal(unitPrice(1700, undefined, tiers, 6), 1600);
  assert.equal(unitPrice(1700, undefined, tiers, 11), 1600);
  assert.equal(unitPrice(1700, undefined, tiers, 12), 1500);
  assert.equal(unitPrice(1700, undefined, tiers, 500), 1500);
  // El precio propio manda siempre: ni el producto ni el precio por mayor lo tocan.
  assert.equal(unitPrice(1700, 1000, tiers, 50), 1000);
  assert.equal(unitPrice(1700, 2500, tiers, 50), 2500);
  // El precio por mayor nunca sube el precio: si la oferta ya lo deja más barato, vale la oferta.
  assert.equal(unitPrice(1400, undefined, tiers, 12), 1400);
  // Sin escalones.
  assert.equal(unitPrice(1700, undefined, [], 99), 1700);

  assert.deepEqual(reachedTier(tiers, 5), null);
  assert.deepEqual(reachedTier(tiers, 12), { minQty: 12, price: 1500 });
});

test("lectura tolerante: precios propios y escalones mal escritos se descartan", () => {
  assert.equal(readOwnPrice(1000), 1000);
  assert.equal(readOwnPrice(999.6), 1000);
  for (const bad of [0, -5, "1000", null, undefined, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(readOwnPrice(bad), undefined);
  }

  // Desordenados, con uno que no rebaja, uno repetido y basura: quedan ordenados y decrecientes.
  const raw = [
    { minQty: 12, price: 1500 },
    { minQty: 6, price: 1600 },
    { minQty: 6, price: 1550 },
    { minQty: 24, price: 1500 },
    { minQty: 1, price: 100 },
    { minQty: "3", price: 1650 },
    { minQty: 48, price: 0 },
    "x",
    null,
  ];
  assert.deepEqual(readPriceTiers(raw), [{ minQty: 6, price: 1600 }, { minQty: 12, price: 1500 }]);
  assert.deepEqual(readPriceTiers(undefined), []);
  assert.deepEqual(readPriceTiers({}), []);
  // Como mucho cuatro escalones.
  const many = [2, 3, 4, 5, 6, 7].map((minQty) => ({ minQty, price: 2000 - minQty * 10 }));
  assert.equal(readPriceTiers(many).length, 4);

  // Solo valen los que rebajan el precio normal del producto.
  assert.deepEqual(readWholesale(raw, 1600), [{ minQty: 12, price: 1500 }]);
  assert.deepEqual(readWholesale(raw, 1500), []);
});

test("el catálogo lee precio propio, agotado y precio por mayor; lo inválido no rompe el producto", () => {
  const catalog = parseCatalog({
    categories: [{ id: "cocina", name: "Cocina" }],
    products: [{
      id: "p1", slug: "shampoo", name: "Shampoo", brand: "Marca", category: "cocina",
      price: 1700, rating: 0, reviews: 0, stock: 10, createdAt: "2026-12-01", images: ["a.webp"],
      variantName: "Tipo",
      variants: [
        { id: "a", label: "A" },
        { id: "b", label: "B", price: 1000, soldOut: true },
        { id: "c", label: "C", price: -1, soldOut: "sí" },
      ],
      wholesale: [{ minQty: 6, price: 1600 }, { minQty: 12, price: 1900 }, { minQty: 3, price: 1700 }],
    }],
  }, { onDiscard: () => assert.fail("no debe descartar el producto") });

  const [product] = catalog.products;
  assert.deepEqual(product.variants, [
    { id: "a", label: "A" },
    { id: "b", label: "B", price: 1000, soldOut: true },
    { id: "c", label: "C" },
  ]);
  // El de 3 unidades no rebaja (1700 = precio) y el de 12 es más caro que el de 6: solo queda uno.
  assert.deepEqual(product.wholesale, [{ minQty: 6, price: 1600 }]);

  // Un producto sin nada de esto queda como siempre: sin la clave.
  const plain = parseCatalog({
    categories: [{ id: "cocina", name: "Cocina" }],
    products: [{ id: "p2", slug: "x", name: "X", brand: "M", category: "cocina", price: 500, rating: 0, reviews: 0, stock: 1, createdAt: "2026-12-01", images: ["a.webp"] }],
  }).products[0];
  assert.equal("wholesale" in plain, false);
  assert.deepEqual(plain.variants, [{ id: "unica", label: "Única" }]);
});

/* ---------------------------- Disponibilidad ---------------------------- */

test("agotado: sin stock, o con todas las variantes agotadas", () => {
  assert.equal(isSoldOut(SHAMPOO), false);
  assert.equal(isSoldOut(makeProduct({ id: "a", stock: 0 })), true);
  const allOut = makeProduct({ id: "b", stock: 50, variants: [{ id: "x", label: "X", soldOut: true }, { id: "y", label: "Y", soldOut: true }] });
  assert.equal(isSoldOut(allOut), true);

  assert.equal(isVariantAvailable(SHAMPOO, SHAMPOO.variants[0]), true);
  assert.equal(isVariantAvailable(SHAMPOO, SHAMPOO.variants[2]), false);
  assert.equal(isVariantAvailable(makeProduct({ id: "c", stock: 0 }), { id: "unica", label: "Única" }), false);

  // La tarjeta y los filtros preguntan lo mismo.
  assert.deepEqual(cardButton(allOut), { action: "add", label: "Agotado", disabled: true });
  assert.equal(cardBadges(allOut).some((badge) => badge.text === "Agotado"), true);
  assert.deepEqual(cardButton(SHAMPOO), { action: "choose", label: "Elegir", disabled: false });
  const repository = createCatalogRepository([allOut, SOAP], CATEGORIES);
  const inStock = runQuery({ ...DEFAULT_QUERY, inStock: true }, { repository, searchIndex: NO_SEARCH, favorites: new Set() });
  assert.deepEqual(inStock.items.map((product) => product.id), ["jabon"]);
});

/* ---------------------------- Precio anunciado ---------------------------- */

test("precio anunciado: el más bajo disponible, con «Desde» si hay variantes más caras", () => {
  assert.equal(hasOwnPrices(SOAP), false);
  assert.deepEqual(shownPrice(SOAP), { cents: 500, isFrom: false });
  assert.deepEqual(shownPrice(makeProduct({ id: "s", price: 800, compareAt: 1000 })), { cents: 800, isFrom: false, compareAt: 1000 });

  // 180 ml a S/ 10 y el resto a S/ 17: «Desde S/ 10.00», sin tachado.
  assert.equal(hasOwnPrices(SHAMPOO), true);
  assert.deepEqual(shownPrice(SHAMPOO), { cents: 1000, isFrom: true });
  assert.equal(shownPriceText(SHAMPOO, soles), "Desde S/ 10.00");
  assert.equal(shownPriceText(SOAP, soles), "S/ 5.00");
  assert.equal(shownPriceText(SHAMPOO, formatMoney), `Desde ${formatMoney(1000)}`);
  assert.equal(productTitle(SHAMPOO), "Shampoo · desde S/ 10.00 | Núa");
  assert.equal(productTitle(SOAP), "Jabón · S/ 5.00 | Núa");

  // Una variante agotada no cuenta: si la barata se agota, el precio anunciado sube.
  const cheapGone = { ...SHAMPOO, variants: SHAMPOO.variants.map((variant) => (variant.id === "chico" ? { ...variant, soldOut: true } : variant)) };
  assert.deepEqual(shownPrice(cheapGone), { cents: 1700, isFrom: false });
  // Todas con el mismo precio propio: no hay «Desde».
  const sameOwn = makeProduct({ id: "t", price: 900, variants: [{ id: "a", label: "A", price: 700 }, { id: "b", label: "B", price: 700 }] });
  assert.deepEqual(shownPrice(sameOwn), { cents: 700, isFrom: false });

  assert.equal(listPrice(SHAMPOO, SHAMPOO.variants[0]), 1700);
  assert.equal(listPrice(SHAMPOO, SHAMPOO.variants[3]), 1000);

  // Filtrar y ordenar por precio usa ese mismo precio.
  const cheapFirst = runQuery({ ...DEFAULT_QUERY, sort: "price-asc" }, { repository: REPOSITORY, searchIndex: NO_SEARCH, favorites: new Set() });
  assert.deepEqual(cheapFirst.items.map((product) => product.id), ["jabon", "shampoo"]);
  const upTo12 = runQuery({ ...DEFAULT_QUERY, priceMax: 1200 }, { repository: REPOSITORY, searchIndex: NO_SEARCH, favorites: new Set() });
  assert.deepEqual(upTo12.items.map((product) => product.id).sort(), ["jabon", "shampoo"]);
  assert.deepEqual(REPOSITORY.priceBounds, { min: 500, max: 1000 });
});

test("datos para buscadores: una oferta, o un rango si las variantes cuestan distinto", () => {
  const single = productStructuredData(SOAP, "https://nua.pe");
  assert.equal(single.offers["@type"], "Offer");
  assert.equal(single.offers.price, "5.00");
  assert.equal(single.offers.availability, "https://schema.org/InStock");

  const range = productStructuredData(SHAMPOO, "https://nua.pe");
  assert.equal(range.offers["@type"], "AggregateOffer");
  assert.equal(range.offers.lowPrice, "10.00");
  assert.equal(range.offers.highPrice, "17.00");
  // Tres variantes se pueden pedir (la de mentol está agotada).
  assert.equal(range.offers.offerCount, 3);
  assert.equal(shareDescription(SHAMPOO), "Desde S/ 10.00 · Descripción.");

  const gone = makeProduct({ id: "g", stock: 9, variants: [{ id: "a", label: "A", soldOut: true }, { id: "b", label: "B", soldOut: true }] });
  assert.equal(productStructuredData(gone, "https://nua.pe").offers.availability, "https://schema.org/OutOfStock");
  assert.match(shareDescription(gone), /Agotado por ahora/);
});

/* ---------------------------- La lista ---------------------------- */

test("la lista pone a cada línea su precio: propio, del producto o por mayor", () => {
  // 4 de un tipo y 2 de otro: 6 unidades a precio del producto alcanzan el primer escalón.
  const lines = [
    { productId: "shampoo", variantId: "hidratacion", qty: 4 },
    { productId: "shampoo", variantId: "men", qty: 2 },
    { productId: "shampoo", variantId: "chico", qty: 5 },
    { productId: "jabon", variantId: "unica", qty: 3 },
  ];
  const resolved = resolveCart(lines, REPOSITORY);
  assert.deepEqual(resolved.map((line) => [line.variant.id, line.unitPrice, line.lineTotal]), [
    ["hidratacion", 1600, 6400],
    ["men", 1600, 3200],
    // La presentación chica tiene precio propio y no cuenta para el precio por mayor.
    ["chico", 1000, 5000],
    ["unica", 500, 1500],
  ]);
  assert.deepEqual(summarizeList(resolved), { itemCount: 14, total: 16100 });

  // Con 5 unidades a precio del producto todavía no hay rebaja, aunque haya 20 de la chica.
  const short = resolveCart([
    { productId: "shampoo", variantId: "hidratacion", qty: 5 },
    { productId: "shampoo", variantId: "chico", qty: 20 },
  ], REPOSITORY);
  assert.deepEqual(short.map((line) => line.unitPrice), [1700, 1000]);

  assert.equal(unitsAtBasePrice(SHAMPOO, lines.filter((line) => line.productId === "shampoo")), 6);
  assert.equal(priceInOrder(SHAMPOO, SHAMPOO.variants[0], 12), 1500);
  assert.equal(priceInOrder(SHAMPOO, SHAMPOO.variants[3], 12), 1000);

  // La cotización lleva ese mismo precio unitario.
  const quote = buildQuote(resolved, DEFAULT_SETTINGS, { name: "", document: "" }, { reference: "NUA-PRUEBA", website: "nua.pe", now: new Date("2026-12-08T15:00:00Z") });
  assert.deepEqual(quote.rows.map((row) => [row.description, row.unitCents, row.totalCents]), [
    ["Shampoo (Hidratación)", 1600, 6400],
    ["Shampoo (Men)", 1600, 3200],
    ["Shampoo (Manzana 180 ml)", 1000, 5000],
    ["Jabón", 500, 1500],
  ]);
  assert.equal(quote.totalCents, 16100);
});

test("una variante agotada no entra en la lista ni se queda en ella", () => {
  assert.equal(maxQtyForLine([], SHAMPOO, "mentol", LIMIT), 0);
  assert.equal(maxQtyForLine([], SHAMPOO, "men", LIMIT), 20);

  const saved = [
    { productId: "shampoo", variantId: "mentol", qty: 2 },
    { productId: "shampoo", variantId: "men", qty: 1 },
  ];
  assert.deepEqual(normalizeCart(saved, REPOSITORY, LIMIT), [{ productId: "shampoo", variantId: "men", qty: 1 }]);
});

test("cantidades por tipo: cada fila tiene su tope y todas comparten el stock", () => {
  // Stock de sobra: manda el máximo por línea (20), menos lo que ya hay de esa variante en la lista.
  const cart = [{ productId: "shampoo", variantId: "men", qty: 15 }];
  const room = roomForPicks(cart, SHAMPOO, new Map(), LIMIT);
  assert.deepEqual([...room], [["hidratacion", 20], ["men", 5], ["mentol", 0], ["chico", 20]]);
  assert.equal(unitsInLine(cart, "shampoo", "men"), 15);
  assert.equal(unitsInLine(cart, "shampoo", "chico"), 0);

  // Stock justo: 10 unidades entre todos los tipos; 2 ya están en la lista.
  const scarce = { ...SHAMPOO, stock: 10 };
  const scarceCart = [{ productId: "shampoo", variantId: "men", qty: 2 }];
  assert.deepEqual([...roomForPicks(scarceCart, scarce, new Map(), LIMIT)], [["hidratacion", 8], ["men", 8], ["mentol", 0], ["chico", 8]]);
  // Lo que se marca en una fila se lo quita a las demás, no a ella misma.
  const picks = new Map([["hidratacion", 5], ["chico", 2]]);
  assert.deepEqual([...roomForPicks(scarceCart, scarce, picks, LIMIT)], [["hidratacion", 6], ["men", 1], ["mentol", 0], ["chico", 3]]);

  // Añadir lo marcado: en el orden del producto, sumando a lo que había e ignorando los ceros.
  const after = addPicksToCart(scarceCart, scarce, new Map([["chico", 2], ["hidratacion", 5], ["men", 0]]), LIMIT);
  assert.deepEqual(after, [
    { productId: "shampoo", variantId: "men", qty: 2 },
    { productId: "shampoo", variantId: "hidratacion", qty: 5 },
    { productId: "shampoo", variantId: "chico", qty: 2 },
  ]);
  // No cabe más de lo que queda: de 4 pedidas entra 1 (10 de stock, 9 en la lista).
  const full = addPicksToCart(after, scarce, new Map([["men", 4]]), LIMIT);
  assert.equal(unitsInLine(full, "shampoo", "men"), 3);
  // La lista original no se toca.
  assert.equal(scarceCart.length, 1);
});

/* ---------------------------- El servidor ---------------------------- */

/** El mismo producto tal como está publicado en data/catalogo.json. */
const RAW_CATALOG = {
  categories: [{ id: "cocina", name: "Cocina" }],
  products: [
    {
      id: "shampoo", slug: "shampoo", name: "Shampoo", brand: "Marca", category: "cocina",
      price: 1700, rating: 0, reviews: 0, stock: 100, createdAt: "2026-12-01", images: ["a.webp"],
      variantName: "Tipo",
      variants: [
        { id: "hidratacion", label: "Hidratación" },
        { id: "men", label: "Men" },
        { id: "mentol", label: "Mentol", soldOut: true },
        { id: "chico", label: "Manzana 180 ml", price: 1000 },
      ],
      wholesale: [{ minQty: 6, price: 1600 }, { minQty: 12, price: 1500 }],
    },
    { id: "jabon", slug: "jabon", name: "Jabón", brand: "Marca", category: "cocina", price: 500, rating: 0, reviews: 0, stock: 30, createdAt: "2026-12-01", images: ["a.webp"] },
  ],
};

test("el servidor cobra lo mismo que muestra la tienda", () => {
  const lines = [
    { productId: "shampoo", variantId: "hidratacion", qty: 4 },
    { productId: "shampoo", variantId: "men", qty: 2 },
    { productId: "shampoo", variantId: "chico", qty: 5 },
    { productId: "jabon", variantId: "unica", qty: 3 },
  ];
  const order = priceOrder(RAW_CATALOG, lines, new Date("2026-12-08T15:00:00Z"));
  assert.deepEqual(order.items.map((item) => [item.id, item.quantity, item.unitCents]), [
    ["shampoo:hidratacion", 4, 1600],
    ["shampoo:men", 2, 1600],
    ["shampoo:chico", 5, 1000],
    ["jabon:unica", 3, 500],
  ]);
  assert.equal(order.totalCents, 16100);

  // La misma lista, resuelta en la tienda con el catálogo ya cargado.
  const catalog = parseCatalog(RAW_CATALOG, { now: new Date("2026-12-08T15:00:00Z") });
  const repository = createCatalogRepository(catalog.products, catalog.categories);
  assert.equal(summarizeList(resolveCart(lines, repository)).total, order.totalCents);

  // Las líneas repetidas se suman antes de decidir el escalón: 6 + 6 = 12 unidades.
  const repeated = priceOrder(RAW_CATALOG, [
    { productId: "shampoo", variantId: "men", qty: 6 },
    { productId: "shampoo", variantId: "men", qty: 6 },
  ]);
  assert.deepEqual(repeated.items.map((item) => [item.quantity, item.unitCents]), [[12, 1500]]);
});

test("el servidor no vende una variante agotada", () => {
  const lines = [{ productId: "shampoo", variantId: "mentol", qty: 1 }];
  assert.throws(() => priceOrder(RAW_CATALOG, lines), (error) => error instanceof OrderError && error.message === "«Shampoo» (Mentol) está agotado.");

  // Un pedido que ya llegó por WhatsApp se anota igual, con el aviso para el dueño.
  const lenient = priceOrder(RAW_CATALOG, lines, new Date(), { lenient: true });
  assert.deepEqual(lenient.issues, ["«Shampoo»: «Mentol» figura agotado."]);
  assert.equal(lenient.items.length, 1);
});

test("con oferta vigente, el precio por mayor solo se aplica si mejora la oferta", () => {
  const onSale = structuredClone(RAW_CATALOG);
  // De S/ 17 a S/ 15.50 hasta fin de mes; por mayor: 6 a S/ 16, 12 a S/ 15.
  Object.assign(onSale.products[0], { price: 1550, compareAt: 1700, saleEndsAt: "2026-12-31" });
  const during = new Date("2026-12-08T15:00:00Z");
  const six = priceOrder(onSale, [{ productId: "shampoo", variantId: "men", qty: 6 }], during);
  assert.equal(six.items[0].unitCents, 1550);
  const twelve = priceOrder(onSale, [{ productId: "shampoo", variantId: "men", qty: 12 }], during);
  assert.equal(twelve.items[0].unitCents, 1500);
  // Vencida la oferta, vuelve el precio normal y el escalón de 6 ya rebaja.
  const after = priceOrder(onSale, [{ productId: "shampoo", variantId: "men", qty: 6 }], new Date("2027-01-02T15:00:00Z"));
  assert.equal(after.items[0].unitCents, 1600);

  assert.equal(soles(1550), "S/ 15.50");
});

test("oferta y precios propios: la rebaja solo se anuncia donde de verdad rebaja", () => {
  /**
   * Producto en oferta (de S/ 17 a S/ 15) con una variante de precio propio.
   * @param {number} ownPrice
   */
  const onSaleWith = (ownPrice) => makeProduct({
    id: "oferta",
    name: "Shampoo",
    price: 1500,
    compareAt: 1700,
    saleEndsAt: "2026-12-31",
    stock: 50,
    variantName: "Tipo",
    variants: [{ id: "normal", label: "Normal" }, { id: "otra", label: "Otra presentación", price: ownPrice }],
  });

  // La presentación barata (S/ 10) no está rebajada: «Desde S/ 10.00» sin tachado ni cifra de rebaja.
  const cheaperOwn = onSaleWith(1000);
  assert.deepEqual(shownPrice(cheaperOwn), { cents: 1000, isFrom: true });
  assert.equal(shownDiscount(cheaperOwn), 0);
  assert.equal(isOnSale(cheaperOwn), true);
  assert.deepEqual(cardBadges(cheaperOwn).map((badge) => badge.text), ["Rebaja"]);
  assert.equal(variantCompareAt(cheaperOwn, cheaperOwn.variants[0]), 1700);
  assert.equal(variantCompareAt(cheaperOwn, cheaperOwn.variants[1]), undefined);

  // El precio más bajo es el rebajado: se anuncia con su tachado y su porcentaje.
  const dearerOwn = onSaleWith(3000);
  assert.deepEqual(shownPrice(dearerOwn), { cents: 1500, isFrom: true, compareAt: 1700 });
  assert.equal(shownDiscount(dearerOwn), 12);
  assert.deepEqual(cardBadges(dearerOwn).map((badge) => badge.text), ["Rebaja −12 %"]);
  const card = productCardHtml(dearerOwn, { categoryName: "Shampoo", photoLoading: "lazy" });
  assert.match(card, /<span class="price__from">Desde <\/span><span class="price__current price__current--sale">S\/[\s ]15\.00<\/span><s class="price__before">/);

  // Todas las variantes con precio propio: la oferta del producto no rebaja nada y no se anuncia.
  const allOwn = makeProduct({
    id: "propias",
    price: 1500,
    compareAt: 1700,
    variants: [{ id: "a", label: "A", price: 900 }, { id: "b", label: "B", price: 1200 }],
  });
  assert.equal(isOnSale(allOwn), false);
  assert.deepEqual(cardBadges(allOwn), []);
  assert.deepEqual(shownPrice(allOwn), { cents: 900, isFrom: true });

  // …y si la única rebajada está agotada, tampoco.
  const saleGone = makeProduct({
    id: "sin-rebajada",
    price: 1500,
    compareAt: 1700,
    variants: [{ id: "a", label: "A", soldOut: true }, { id: "b", label: "B", price: 1200 }],
  });
  assert.equal(isOnSale(saleGone), false);
  assert.deepEqual(shownPrice(saleGone), { cents: 1200, isFrom: false });

  // Un producto corriente en oferta sigue igual que siempre.
  const plain = makeProduct({ id: "llano", price: 800, compareAt: 1000 });
  assert.equal(isOnSale(plain), true);
  assert.equal(shownDiscount(plain), 20);
  assert.deepEqual(cardBadges(plain).map((badge) => badge.text), ["Rebaja −20 %"]);
  assert.equal(isOnSale(makeProduct({ id: "sin", price: 800 })), false);

  // El filtro «En oferta» usa la misma regla.
  const repository = createCatalogRepository([cheaperOwn, allOwn, plain, SOAP], CATEGORIES);
  const onSale = runQuery({ ...DEFAULT_QUERY, onSale: true }, { repository, searchIndex: NO_SEARCH, favorites: new Set() });
  assert.deepEqual(onSale.items.map((product) => product.id).sort(), ["llano", "oferta"]);

  // Cotización: la validez se acorta por el fin de la oferta solo si la línea lleva el precio rebajado.
  const context = { reference: "NUA-PRUEBA", website: "nua.pe", now: new Date("2026-12-28T15:00:00Z") };
  const client = { name: "", document: "" };
  const saleLine = resolveCart([{ productId: "oferta", variantId: "normal", qty: 1 }], repository);
  const ownLine = resolveCart([{ productId: "oferta", variantId: "otra", qty: 1 }], repository);
  const quoteOfSale = buildQuote(saleLine, DEFAULT_SETTINGS, client, context);
  const quoteOfOwn = buildQuote(ownLine, DEFAULT_SETTINGS, client, context);
  assert.equal(quoteOfSale.validUntil, "2026-12-31");
  assert.notEqual(quoteOfOwn.validUntil, "2026-12-31");
  assert.ok(quoteOfOwn.validUntil > "2026-12-31", quoteOfOwn.validUntil);
});

test("precio por mayor a la vista: qué escalones se anuncian, cuál sigue y cuánto falta", () => {
  // Los escalones del producto, tal cual, mientras rebajen lo que hoy cuesta.
  assert.deepEqual(wholesaleSteps(SHAMPOO), [{ minQty: 6, price: 1600 }, { minQty: 12, price: 1500 }]);
  assert.deepEqual(wholesaleSteps(SOAP), []);
  // En oferta por debajo de un escalón, ese escalón no se anuncia: ya no abarata nada.
  const onSale = { ...SHAMPOO, price: 1550, compareAt: 1700 };
  assert.deepEqual(wholesaleSteps(onSale), [{ minQty: 12, price: 1500 }]);
  // Si todas las variantes tienen precio propio, el precio por mayor no se aplica a ninguna.
  const allOwn = { ...SHAMPOO, variants: [{ id: "a", label: "A", price: 900 }, { id: "b", label: "B", price: 1200 }] };
  assert.deepEqual(wholesaleSteps(allOwn), []);

  // El siguiente escalón.
  const steps = wholesaleSteps(SHAMPOO);
  assert.deepEqual(nextTier(steps, 0), { minQty: 6, price: 1600 });
  assert.deepEqual(nextTier(steps, 5), { minQty: 6, price: 1600 });
  assert.deepEqual(nextTier(steps, 6), { minQty: 12, price: 1500 });
  assert.equal(nextTier(steps, 12), null);
  assert.equal(nextTier([], 3), null);

  // Lo que le falta a un pedido: cuentan solo las variantes sin precio propio.
  assert.deepEqual(wholesaleOffer(SHAMPOO, [{ variantId: "hidratacion", qty: 3 }, { variantId: "men", qty: 1 }]), { missing: 2, price: 1600 });
  assert.deepEqual(wholesaleOffer(SHAMPOO, [{ variantId: "hidratacion", qty: 4 }, { variantId: "chico", qty: 9 }]), { missing: 2, price: 1600 });
  assert.deepEqual(wholesaleOffer(SHAMPOO, [{ variantId: "hidratacion", qty: 7 }]), { missing: 5, price: 1500 });
  // Nada que ofrecer: ya está en el mejor precio, solo lleva variantes con precio propio, o no hay precio por mayor.
  assert.equal(wholesaleOffer(SHAMPOO, [{ variantId: "hidratacion", qty: 12 }]), null);
  assert.equal(wholesaleOffer(SHAMPOO, [{ variantId: "chico", qty: 5 }]), null);
  assert.equal(wholesaleOffer(SOAP, [{ variantId: "unica", qty: 5 }]), null);
  // Tampoco se ofrece un escalón que el stock no deja alcanzar.
  assert.equal(wholesaleOffer({ ...SHAMPOO, stock: 5 }, [{ variantId: "hidratacion", qty: 3 }]), null);
  assert.deepEqual(wholesaleOffer({ ...SHAMPOO, stock: 8 }, [{ variantId: "hidratacion", qty: 7 }]), null);

  // Lo que dice la ficha bajo los escalones.
  assert.equal(wholesaleHint(steps, 0), "");
  assert.equal(norm(wholesaleHint(steps, 1)), "Con 5 unidades más, cada una te sale a S/ 16.00.");
  assert.equal(norm(wholesaleHint(steps, 5)), "Con 1 unidad más, cada una te sale a S/ 16.00.");
  assert.equal(norm(wholesaleHint(steps, 6)), "Con 6 unidades más, cada una te sale a S/ 15.00.");
  assert.equal(norm(wholesaleHint(steps, 40)), "Ya llevas el mejor precio: S/ 15.00 cada una.");

  // La tarjeta anuncia el primer escalón, igual en el navegador y en el servidor.
  assert.equal(norm(cardWholesaleNote(SHAMPOO) ?? ""), "6 o más: S/ 16.00 c/u");
  assert.equal(cardWholesaleNote(SOAP), null);
  assert.equal(cardWholesaleNote({ ...SHAMPOO, stock: 0 }), null);

  // La misma frase, con el importe escrito como en lo que se imprime (catálogo en PDF).
  assert.equal(wholesaleTeaser(SHAMPOO, soles), "6 o más: S/ 16.00 c/u");
  // Con una oferta por debajo del primer escalón, se anuncia el primero que de verdad abarata.
  assert.equal(wholesaleTeaser(onSale, soles), "12 o más: S/ 15.00 c/u");
  assert.equal(wholesaleTeaser(SOAP, soles), null);
  assert.equal(wholesaleTeaser(allOwn, soles), null);
  const card = productCardHtml(SHAMPOO, { categoryName: "Shampoo", photoLoading: "lazy" });
  assert.match(norm(card), /<p class="product-card__wholesale mono">6 o más: S\/ 16\.00 c\/u<\/p><div class="product-card__foot">/);
  assert.equal(productCardHtml(SOAP, { categoryName: "Jabones", photoLoading: "lazy" }).includes("product-card__wholesale"), false);
});

test("precio por mayor en el panel: qué se acepta y con qué palabras se rechaza", () => {
  // Bien: cada escalón pide más y cuesta menos.
  assert.equal(wholesaleIssue([], 1700), null);
  assert.equal(wholesaleIssue([{ minQty: 6, price: 1600 }], 1700), null);
  assert.equal(wholesaleIssue([{ minQty: 6, price: 1600 }, { minQty: 12, price: 1500 }, { minQty: 24, price: 1400 }, { minQty: 48, price: 1300 }], 1700), null);
  // Mal.
  assert.equal(wholesaleIssue([{ minQty: 1, price: 1600 }], 1700), "Precio por mayor: la cantidad mínima debe ser 2 o más.");
  assert.equal(wholesaleIssue([{ minQty: 6, price: 1700 }], 1700), "Precio por mayor: debe ser menor que el precio normal del producto.");
  assert.equal(wholesaleIssue([{ minQty: 6, price: 0 }], 1700), "Precio por mayor: debe ser menor que el precio normal del producto.");
  assert.equal(wholesaleIssue([{ minQty: 12, price: 1500 }, { minQty: 6, price: 1400 }], 1700), "Precio por mayor: cada escalón debe pedir más unidades que el anterior.");
  assert.equal(wholesaleIssue([{ minQty: 6, price: 1500 }, { minQty: 12, price: 1600 }], 1700), "Precio por mayor: cada escalón debe costar menos que el anterior.");
  assert.equal(wholesaleIssue([{ minQty: 2.5, price: 1500 }], 1700), "Precio por mayor: la cantidad mínima debe ser 2 o más.");
  const five = [2, 3, 4, 5, 6].map((minQty) => ({ minQty, price: 1700 - minQty * 10 }));
  assert.equal(wholesaleIssue(five, 1700), "Precio por mayor: como mucho 4 escalones.");
});
