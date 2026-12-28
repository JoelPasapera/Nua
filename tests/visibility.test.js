/**
 * @file Pruebas de lo que decide el dueño sobre cómo se presenta la tienda:
 * productos destacados (van primero), productos ocultos (no existen para la
 * tienda ni para el servidor) y el texto de la portada, que el servidor y el
 * navegador deben escribir igual.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { parseCatalog } from "../js/data/catalog-loader.js";
import { DEFAULT_SETTINGS, parseSettings } from "../js/data/store-settings.js";
import { createCatalogRepository } from "../js/domain/catalog-repository.js";
import { DEFAULT_QUERY, runQuery } from "../js/domain/catalog-query.js";
import { SearchIndex } from "../js/domain/search-index.js";
import { HOME_DESCRIPTION, HOME_TITLE } from "../js/domain/seo-text.js";
import { firstPage } from "../js/domain/storefront.js";
import { serializeCatalog, validateCatalog } from "../js/admin/catalog-serializer.js";
import { allHidden, changedCount, withVisibility } from "../js/admin/bulk/selection-ops.js";
import { readCatalog } from "../server/catalog-view.js";
import { OrderError, priceOrder } from "../server/checkout.js";
import { buildSitemap } from "../server/sitemap.js";
import { homeHeadingHtml } from "../server/store-markup.js";
import { buildCategoryPage, buildHomePage, buildProductPage } from "../server/store-page.js";

const ORIGIN = "https://nua.pe";
const NOW = new Date("2026-12-08T15:00:00Z");
const TEMPLATE = readFileSync(new URL("../index.html", import.meta.url), "utf8");

/** Campos que el catálogo publicado trae siempre. */
const COMMON = { brand: "Núa", rating: 0, reviews: 0, stock: 10, createdAt: "2026-06-01", tags: [], description: "" };

/**
 * Producto del catálogo publicado (JSON crudo).
 * @param {string} id
 * @param {string} category
 * @param {Record<string, unknown>} [extra]
 * @returns {Record<string, unknown>}
 */
function rawProduct(id, category, extra = {}) {
  return { ...COMMON, id, slug: id, name: `Producto ${id}`, price: 1000, category, images: [`assets/productos/${id}/a.webp`], ...extra };
}

const CATEGORIES = [
  { id: "jabones", name: "Jabones y baño" },
  { id: "jabon-barra", name: "Jabón en barra", parent: "jabones" },
  { id: "cabello", name: "Cuidado del cabello" },
  { id: "shampoo", name: "Shampoo", parent: "cabello" },
];

/** Dos jabones muy valorados, dos shampoos sin valorar (uno destacado) y un producto oculto. */
const CATALOG = {
  categories: CATEGORIES,
  products: [
    rawProduct("jabon-1", "jabon-barra", { rating: 5, reviews: 200 }),
    rawProduct("jabon-2", "jabon-barra", { rating: 4.8, reviews: 90 }),
    rawProduct("shampoo-1", "shampoo"),
    rawProduct("shampoo-2", "shampoo", { featured: true }),
    rawProduct("oculto", "shampoo", { hidden: true, featured: true, rating: 5, reviews: 500 }),
  ],
  popular: ["oculto", "jabon-1"],
};

/**
 * Ids de la primera página de una consulta.
 * @param {import("../js/types.js").Product[]} products
 * @param {Partial<import("../js/types.js").CatalogQuery>} [query]
 * @returns {string[]}
 */
function order(products, query = {}) {
  const repository = createCatalogRepository(products, CATEGORIES);
  const searchIndex = new SearchIndex(repository.products, repository.categoriesById);
  const result = runQuery({ ...DEFAULT_QUERY, ...query }, { repository, searchIndex, favorites: new Set() });
  return result.items.map((product) => product.id);
}

test("oculto: la tienda no lo lee; el panel sí", () => {
  /** @type {string[]} */
  const discarded = [];
  const store = parseCatalog(CATALOG, { now: NOW, onDiscard: (_position, reason) => discarded.push(reason) });
  assert.deepEqual(store.products.map((product) => product.id), ["jabon-1", "jabon-2", "shampoo-1", "shampoo-2"]);
  // No es un producto mal escrito: no se avisa como descartado.
  assert.deepEqual(discarded, []);
  // Tampoco cuenta entre los más pedidos.
  assert.deepEqual(store.popular, ["jabon-1"]);

  const panel = parseCatalog(CATALOG, { now: NOW, includeHidden: true });
  assert.equal(panel.products.length, 5);
  const hidden = panel.products.find((product) => product.id === "oculto");
  assert.equal(hidden?.hidden, true);
  assert.equal(hidden?.featured, true);
  // Las marcas solo existen cuando están puestas.
  const plain = panel.products.find((product) => product.id === "jabon-1");
  assert.equal(plain !== undefined && "hidden" in plain, false);
  assert.equal(plain !== undefined && "featured" in plain, false);
  // Solo vale `true`: otro valor es como no tenerla.
  const odd = parseCatalog({ categories: CATEGORIES, products: [rawProduct("x", "shampoo", { hidden: "sí", featured: 1 })] }, { now: NOW });
  assert.deepEqual(odd.products.map((product) => [product.id, product.hidden, product.featured]), [["x", undefined, undefined]]);

  // Un producto visible puede usar el enlace de uno oculto en la tienda (el oculto no ocupa sitio)…
  const sameSlug = { categories: CATEGORIES, products: [rawProduct("a", "shampoo", { slug: "igual", hidden: true }), rawProduct("b", "shampoo", { slug: "igual" })] };
  assert.deepEqual(parseCatalog(sameSlug, { now: NOW }).products.map((product) => product.id), ["b"]);
  // …pero el panel los tiene a los dos delante y no deja publicar dos con el mismo enlace.
  const both = [rawProduct("a", "shampoo", { slug: "igual", hidden: true }), rawProduct("b", "shampoo", { slug: "igual" })].map((raw) => /** @type {any} */ ({ ...raw, specs: [], thumbnail: "a.webp", variantName: "Opción", variants: [] }));
  assert.ok(validateCatalog(both, CATEGORIES).some((issue) => /enlace|slug/i.test(issue.message)));
});

test("oculto: el panel lo guarda tal cual y vuelve a leerlo", () => {
  const panel = parseCatalog(CATALOG, { now: NOW, includeHidden: true });
  const saved = JSON.parse(serializeCatalog(panel.products, panel.categories));
  assert.deepEqual(saved.products.map((/** @type {any} */ product) => [product.id, product.hidden, product.featured]), [
    ["jabon-1", undefined, undefined],
    ["jabon-2", undefined, undefined],
    ["shampoo-1", undefined, undefined],
    ["shampoo-2", undefined, true],
    ["oculto", true, true],
  ]);
  // Ida y vuelta: lo que se guarda es lo que se vuelve a leer, y la tienda sigue sin ver el oculto.
  /** @param {import("../js/types.js").Product[]} products */
  const marks = (products) => products.map((product) => [product.id, product.hidden === true, product.featured === true]);
  assert.deepEqual(marks(parseCatalog(saved, { now: NOW, includeHidden: true }).products), marks(panel.products));
  assert.deepEqual(parseCatalog(saved, { now: NOW }).products.map((product) => product.id), ["jabon-1", "jabon-2", "shampoo-1", "shampoo-2"]);
});

test("oculto: sin página, sin sitio en el mapa y sin poder pedirse", () => {
  const view = readCatalog(CATALOG, NOW);
  assert.equal(view.repository.bySlug.has("oculto"), false);
  assert.equal(buildProductPage(TEMPLATE, view, "oculto", ORIGIN), null);
  assert.equal(buildSitemap(view, ORIGIN).includes("/p/oculto"), false);
  assert.match(buildSitemap(view, ORIGIN), /\/p\/shampoo-2/);
  const category = buildCategoryPage(TEMPLATE, view, "shampoo", ORIGIN) ?? "";
  assert.match(category, /Shampoo: 2 productos/);
  assert.equal(category.includes("Producto oculto"), false);
  assert.equal(buildHomePage(TEMPLATE, view, ORIGIN, {}).includes("Producto oculto"), false);

  // Quien lo tenía en su lista de antes no puede pagarlo…
  const lines = [{ productId: "oculto", variantId: "unica", qty: 1 }, { productId: "jabon-1", variantId: "unica", qty: 2 }];
  assert.throws(() => priceOrder(CATALOG, lines, NOW), (error) => error instanceof OrderError && error.message === "«Producto oculto» ya no está disponible. Quítalo de tu lista.");
  // …y si ya envió el pedido por WhatsApp, se registra lo demás y se avisa al dueño.
  const noted = priceOrder(CATALOG, lines, NOW, { lenient: true });
  assert.deepEqual(noted.items.map((item) => item.id), ["jabon-1:unica"]);
  assert.equal(noted.issues.length, 1);
  assert.match(noted.issues[0], /oculto/);
});

test("ocultar y mostrar varios a la vez", () => {
  const panel = parseCatalog(CATALOG, { now: NOW, includeHidden: true }).products;
  const picked = new Set(["jabon-1", "oculto"]);
  assert.equal(allHidden(panel, picked), false);
  assert.equal(allHidden(panel, new Set(["oculto"])), true);
  assert.equal(allHidden(panel, new Set()), false);

  const hidden = withVisibility(panel, picked, true);
  assert.equal(changedCount(panel, hidden), 1, "el que ya estaba oculto no cambia");
  assert.deepEqual(hidden.filter((product) => product.hidden === true).map((product) => product.id), ["jabon-1", "oculto"]);
  assert.equal(allHidden(hidden, picked), true);

  const shown = withVisibility(hidden, picked, false);
  assert.equal(changedCount(hidden, shown), 2);
  assert.ok(shown.every((product) => !("hidden" in product)));
  // El original no se toca.
  assert.equal(panel[0].hidden, undefined);
});

test("destacado: abre la portada y su categoría; nunca adelanta a lo que se busca", () => {
  const { products } = parseCatalog(CATALOG, { now: NOW });

  // Portada: el destacado va primero, aunque no tenga valoraciones; el resto, un departamento cada vez.
  assert.deepEqual(order(products), ["shampoo-2", "jabon-1", "shampoo-1", "jabon-2"]);
  // Sin destacados, la portada es la de siempre.
  const none = products.map((product) => ({ ...product, featured: undefined }));
  assert.deepEqual(order(none), ["jabon-1", "shampoo-1", "jabon-2"].concat(["shampoo-2"]));
  // En su categoría también va primero.
  assert.deepEqual(order(products, { category: "shampoo" }), ["shampoo-2", "shampoo-1"]);
  // Varios destacados conservan entre sí el orden de siempre (el más valorado delante).
  const two = products.map((product) => (product.id === "jabon-2" ? { ...product, featured: true } : product));
  assert.deepEqual(order(two), ["jabon-2", "shampoo-2", "jabon-1", "shampoo-1"]);

  // Un destacado agotado no encabeza nada.
  const soldOut = products.map((product) => (product.id === "shampoo-2" ? { ...product, stock: 0 } : product));
  assert.deepEqual(order(soldOut), ["jabon-1", "shampoo-1", "jabon-2", "shampoo-2"]);

  // Con otro orden elegido, manda ese orden.
  assert.deepEqual(order(products, { sort: "name" }), ["jabon-1", "jabon-2", "shampoo-1", "shampoo-2"]);
  // Al buscar, manda lo que se busca.
  const named = products.map((product) => (product.id === "jabon-1" ? { ...product, name: "Jabón de avena" } : product));
  assert.deepEqual(order(named, { text: "avena" }), ["jabon-1"]);

  // El servidor pinta esa misma primera página.
  const view = readCatalog(CATALOG, NOW);
  assert.deepEqual(firstPage(view.repository).items.map((product) => product.id), ["shampoo-2", "jabon-1", "shampoo-1", "jabon-2"]);
  const home = buildHomePage(TEMPLATE, view, ORIGIN, {});
  assert.ok(home.indexOf("Producto shampoo-2") < home.indexOf("Producto jabon-1"));
});

test("portada: el servidor escribe el titular, la presentación y los textos para Google de la tienda", () => {
  const view = readCatalog(CATALOG, NOW);
  const heading = (/** @type {string} */ html) => html.slice(html.indexOf("<!--ssr:h1-->") + "<!--ssr:h1-->".length, html.indexOf("<!--/ssr:h1-->"));
  const lead = (/** @type {string} */ html) => html.slice(html.indexOf("<!--ssr:lead-->") + "<!--ssr:lead-->".length, html.indexOf("<!--/ssr:lead-->"));

  // De fábrica: el mismo titular que trae index.html (salvo el salto de línea), con sus textos de fábrica.
  const factory = buildHomePage(TEMPLATE, view, ORIGIN, {}, DEFAULT_SETTINGS);
  const scribble = '<span class="intro__scribble">hecho con cuidado<svg viewBox="0 0 300 20" preserveAspectRatio="none" aria-hidden="true"><path d="M2 14 C 60 4, 120 18, 180 9 S 270 6, 298 12"></path></svg></span>';
  assert.equal(heading(factory), `Tu aseo de cada día, ${scribble}`);
  assert.equal(heading(factory), homeHeadingHtml(DEFAULT_SETTINGS.home));
  assert.equal(lead(factory), DEFAULT_SETTINGS.home.lead);
  assert.ok(factory.includes(`<title>${HOME_TITLE}</title>`));
  assert.ok(factory.includes(`<meta name="description" content="${HOME_DESCRIPTION}">`));
  // La plantilla estática (lo que se ve sin servidor) dice lo mismo que el titular de fábrica.
  const normalize = (/** @type {string} */ html) => html.replace(/\s+/g, " ").replace(/"\/>/g, '"></path>').trim();
  assert.equal(normalize(heading(TEMPLATE)), normalize(heading(factory)));
  assert.equal(lead(TEMPLATE), lead(factory));
  // Sin los datos de la tienda (una llamada antigua), vale lo de fábrica.
  assert.equal(heading(buildHomePage(TEMPLATE, view, ORIGIN, {})), heading(factory));

  // Con el texto de la tienda.
  const store = parseSettings({ home: { heading: "Todo para tu aseo & más,", highlight: "al por mayor", lead: 'Shampoo, jabones y "afeitado" de las marcas de siempre.', seoTitle: "Núa · Aseo al por mayor en Lima" } });
  const own = buildHomePage(TEMPLATE, view, ORIGIN, {}, store);
  assert.equal(heading(own), 'Todo para tu aseo &amp; más, <span class="intro__scribble">al por mayor<svg viewBox="0 0 300 20" preserveAspectRatio="none" aria-hidden="true"><path d="M2 14 C 60 4, 120 18, 180 9 S 270 6, 298 12"></path></svg></span>');
  assert.equal(lead(own), "Shampoo, jabones y &quot;afeitado&quot; de las marcas de siempre.");
  assert.ok(own.includes("<title>Núa · Aseo al por mayor en Lima</title>"));
  assert.ok(own.includes('<meta property="og:title" content="Núa · Aseo al por mayor en Lima">'));
  assert.ok(own.includes('<meta name="description" content="Shampoo, jabones y &quot;afeitado&quot; de las marcas de siempre.">'));
  const jsonLd = [...own.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((match) => JSON.parse(match[1]));
  assert.equal(jsonLd.find((data) => data["@type"] === "OnlineStore")?.description, 'Shampoo, jabones y "afeitado" de las marcas de siempre.');

  // Sin frase subrayada, el titular va solo.
  const bare = parseSettings({ home: { heading: "Aseo para tu negocio", highlight: "", lead: "Pide por WhatsApp." } });
  assert.equal(heading(buildHomePage(TEMPLATE, view, ORIGIN, {}, bare)), "Aseo para tu negocio");
  assert.equal(homeHeadingHtml(bare.home), "Aseo para tu negocio");

  // Una categoría conserva su propio encabezado: el texto de la portada es solo de la portada.
  const category = buildCategoryPage(TEMPLATE, view, "shampoo", ORIGIN, store) ?? "";
  assert.equal(heading(category), "Shampoo");
  assert.match(lead(category), /^Shampoo: 2 productos\./);
});
