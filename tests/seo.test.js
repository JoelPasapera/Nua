// @ts-check

/**
 * @file Pruebas del SEO: páginas generadas en el servidor (portada, categoría y
 * producto), datos estructurados, mapa del sitio y cabeceras de seguridad.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { readCatalog, productsIn } from "../server/catalog-view.js";
import { buildCategoryPage, buildHomePage, buildProductPage, imageType, plainPage, replaceBetween } from "../server/store-page.js";
import { productCardHtml } from "../server/store-markup.js";
import { fillMarker, setBooleanAttribute, tag } from "../server/html.js";
import { cardBadges, firstPage, variantSummary } from "../js/domain/storefront.js";
import { DEFAULT_QUERY, runQuery } from "../js/domain/catalog-query.js";
import { SearchIndex } from "../js/domain/search-index.js";
import { formatMoney, formatRating, ratingLabel } from "../js/lib/format.js";
import { makeProduct } from "./fixtures.js";
import { buildSitemap } from "../server/sitemap.js";
import { escapeHtml, shareDescription } from "../server/product-page.js";
import { CONTENT_SECURITY_POLICY } from "../server/security-headers.js";
import { onRequestGet as productFunction } from "../functions/p/[slug].js";
import { onRequestGet as categoryFunction } from "../functions/c/[id].js";
import { onRequestGet as homeFunction } from "../functions/index.js";
import { onRequestGet as sitemapFunction } from "../functions/sitemap.xml.js";
import { onRequestGet as robotsFunction } from "../functions/robots.txt.js";
import { categoryPagePath, parseHash, pathToHash, productPath } from "../js/core/router.js";
import { decodeUriPart } from "../js/lib/uri.js";
import { categoryLead, joinSpanish } from "../js/domain/seo-text.js";

const ORIGIN = "https://nua.pages.dev";
const TEMPLATE = readFileSync(new URL("../index.html", import.meta.url), "utf8");

/** Campos que el catálogo publicado trae siempre (los exige el cargador de la tienda). */
const COMMON = { brand: "Núa", rating: 0, reviews: 0, createdAt: "2026-06-01", tags: [], description: "" };

const CATALOG = {
  categories: [
    { id: "jabones", name: "Jabones y baño" },
    { id: "jabon-barra", name: "Jabón en barra", parent: "jabones" },
    { id: "gel", name: "Gel de ducha", parent: "jabones" },
    { id: "toallas", name: "Toallas" },
    { id: "vacia", name: "Sin productos" },
  ],
  products: [
    {
      ...COMMON,
      id: "p002", slug: "jabon-cafe", name: "Jabón de café <120 g>", price: 1590, compareAt: 1890, stock: 4,
      category: "jabon-barra", description: "Exfolia suave. Hecho a mano en Lima.",
      images: ["assets/productos/jabon-cafe/a.webp"], thumbnail: "assets/productos/jabon-cafe/a-min.webp",
      hoverThumbnail: "assets/productos/jabon-cafe/b-min.webp",
      shareImage: "assets/productos/jabon-cafe/compartir-p002.jpg",
    },
    {
      ...COMMON,
      id: "p003", slug: "gel-coco", name: "Gel de coco", price: 2190, stock: 10, category: "gel", images: ["assets/productos/gel/a.webp"],
      variantName: "Aroma", variants: [{ id: "coco", label: "Coco" }, { id: "menta", label: "Menta" }],
    },
    { ...COMMON, id: "p004", slug: "toalla", name: "Toalla", price: 3990, stock: 0, category: "toallas", images: ["assets/productos/toalla/a.webp"], rating: 5, reviews: 12 },
  ],
};
const VIEW = readCatalog(CATALOG, new Date("2026-11-29T12:00:00Z"));

/**
 * JSON-LD de una página, en orden.
 * @param {string} html
 * @returns {any[]}
 */
function jsonLd(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((match) => JSON.parse(match[1]));
}

test("index.html tiene todas las marcas que rellena el servidor", () => {
  const markers = [
    "<!-- seo:base -->", "<!-- seo:start -->", "<!-- seo:end -->", "<!--ssr:h1-->", "<!--/ssr:h1-->", "<!--ssr:lead-->", "<!--/ssr:lead-->",
    "<!--ssr:departments-->", "<!--ssr:showcase-->", "<!--ssr:filters-count-->", "<!--ssr:count-->", "<!--ssr:chips-->", "<!--ssr:grid-->", "<!--ssr:footer-->",
  ];
  for (const marker of markers) {
    assert.equal(TEMPLATE.split(marker).length, 2, `${marker} debe aparecer una sola vez`);
  }
  // Las dos etiquetas que el servidor oculta o muestra por su atributo.
  assert.match(TEMPLATE, /<section[^>]*\sdata-showcase>/);
  assert.match(TEMPLATE, /<ul[^>]*\sdata-active-chips hidden>/, "sin filtros, la lista de fichas no ocupa sitio");
  // Enlace permanente al Libro de Reclamaciones (Ley 32495).
  assert.match(TEMPLATE, /href="libro-de-reclamaciones"/);
  // Y a la política de privacidad (deber de informar, Ley 29733).
  assert.match(TEMPLATE, /href="privacidad"/);
  // La nota sobre fotos de ejemplo no se ve hasta saber que queda alguna.
  assert.match(TEMPLATE, /<p[^>]*\shidden data-sample-credits>/);
});

test("replaceBetween sustituye entre marcas y tolera marcas ausentes", () => {
  assert.equal(replaceBetween("a<!--x-->b<!--/x-->c", "<!--x-->", "<!--/x-->", "Z"), "a<!--x-->Z<!--/x-->c");
  assert.equal(replaceBetween("sin marcas", "<!--x-->", "<!--/x-->", "Z"), "sin marcas");
});

test("la portada trae canónico, datos de la tienda y tarjetas con enlaces reales", () => {
  const html = buildHomePage(TEMPLATE, VIEW, ORIGIN, { whatsapp: "51916669004" });
  assert.match(html, /<link rel="canonical" href="https:\/\/nua\.pages\.dev\/">/);
  assert.equal(html.includes("<base"), false, "la portada no necesita <base>");
  const [store, site, list] = jsonLd(html);
  assert.equal(store["@type"], "OnlineStore");
  assert.equal(store.contactPoint.telephone, "+51916669004");
  assert.equal(site["@type"], "WebSite");
  assert.equal(list.itemListElement[0].url, `${ORIGIN}/p/jabon-cafe`);
  assert.match(html, /<a class="product-card__link" href="\/p\/gel-coco">Gel de coco<\/a>/);
  // Los agotados van al final.
  assert.ok(html.indexOf("/p/toalla") > html.indexOf("/p/gel-coco"));
  assert.match(html, /<a href="\/c\/jabones">Jabones y baño<\/a>/);
  // Un solo bloque de título: el de la plantilla se reemplaza.
  assert.equal((html.match(/<title>/g) ?? []).length, 1);
});

test("la portada llega ya pintada: departamentos, escaparate, conteo y tarjetas como las de la tienda", () => {
  const html = buildHomePage(TEMPLATE, VIEW, ORIGIN, {});
  // Barra de departamentos con «Todo» marcado.
  assert.match(html, /<button class="departments__btn" type="button" aria-pressed="true" data-department="">Todo<\/button>/);
  assert.match(html, /<button class="departments__btn" type="button" aria-pressed="false" data-department="jabones">Jabones y baño<\/button>/);
  assert.match(html, /<button class="departments__btn" type="button" aria-pressed="false" data-offers="">Ofertas<\/button>/);
  // Escaparate visible, con una tarjeta por departamento con productos (la categoría vacía no sale).
  assert.match(html, /<section[^>]*\sdata-showcase>/);
  assert.match(html, /<button class="showcase__tile" type="button" aria-label="Jabones y baño: 2 productos" data-department="jabones">/);
  assert.match(html, /<span class="showcase__detail">Jabón en barra, Gel de ducha<\/span>/);
  // Un departamento sin productos no se ofrece en la barra, el escaparate ni el pie.
  assert.equal(html.includes('data-department="vacia"'), false);
  assert.equal(html.includes('href="/c/vacia"'), false);
  // Barra del catálogo: conteo y lista de fichas oculta.
  assert.match(html, /data-result-count>3 productos<\/p>/);
  assert.match(html, /data-active-chips hidden><\/ul>/);
  // Tarjeta con la misma estructura y clases que js/ui/components/product-card.js.
  assert.match(html, /<li class="product-card" data-product-id="p002"><article class="product-card__inner" aria-labelledby="card-title-p002">/);
  // En la portada, lo primero que se ve es el escaparate: sus fotos se piden ya y las de las tarjetas, al acercarse.
  assert.match(html, /<span class="showcase__collage" aria-hidden="true"><img class="product-img" src="[^"]+" alt="" width="120" height="120" loading="eager" decoding="async" draggable="false">/);
  assert.match(html, /<img class="product-img" src="assets\/productos\/jabon-cafe\/a-min\.webp" alt="" width="360" height="360" loading="lazy" decoding="async" draggable="false">/);
  assert.match(html, /data-hover-src="assets\/productos\/jabon-cafe\/b-min\.webp" data-photo-frame="">/);
  assert.match(html, /<span class="badge badge--sale mono">Rebaja −16 %<\/span><span class="badge badge--warning mono">Quedan 4<\/span>/);
  assert.match(html, /<span class="price__current price__current--sale">S\/\u00a015\.90<\/span><s class="price__before"><span class="visually-hidden">Antes: <\/span>S\/\u00a018\.90<\/s>/);
  assert.match(html, /<button class="button button--small product-card__add" type="button" aria-describedby="card-title-p002" data-action="add" data-product-id="p002">Añadir<\/button>/);
  assert.match(html, /<button class="button button--small product-card__add" type="button" disabled aria-describedby="card-title-p004" data-action="add" data-product-id="p004">Agotado<\/button>/);
  assert.match(html, /<p class="product-card__variants mono">Aroma: Coco, Menta<\/p>/);
  // Sin reseñas no hay estrellas; con reseñas, sí.
  assert.equal((html.match(/class="rating"/g) ?? []).length, 1);
});

test("un nombre con «$» no duplica trozos de la página", () => {
  const tricky = { ...CATALOG.products[1], id: "p009", slug: "pack", name: "Pack $& y $` más $$5 $1" };
  const view = readCatalog({ ...CATALOG, products: [tricky] }, new Date("2026-11-29T12:00:00Z"));
  const html = buildHomePage(TEMPLATE, view, ORIGIN, {});
  assert.equal(html.split("Pack $&amp; y $` más $$5 $1").length - 1 >= 2, true, "aparece tal cual en la tarjeta y en los datos");
  assert.equal(html.split("<!--ssr:grid-->").length, 1, "la marca se consumió una sola vez");
  assert.equal((html.match(/<ul class="product-grid"/g) ?? []).length, 1);
  assert.equal(fillMarker("a<!--x-->b", "<!--x-->", "$&$`$'"), "a$&$`$'b");
});

test("el servidor solo publica lo que la tienda mostraría", () => {
  const view = readCatalog({
    ...CATALOG,
    products: [
      CATALOG.products[0],
      { ...CATALOG.products[1], slug: "sin-foto", id: "p010", images: [] },
      { ...CATALOG.products[1], slug: "sin-categoria", id: "p011", category: "no-existe" },
      { ...CATALOG.products[1], slug: "mal-escrito", id: "p012", description: 123 },
      { ...CATALOG.products[1], slug: "repetido", id: "p002" },
    ],
  }, new Date("2026-11-29T12:00:00Z"));
  assert.deepEqual(view.products.map((product) => product.slug), ["jabon-cafe"]);
  assert.equal(buildSitemap(view, ORIGIN).includes("sin-foto"), false);
  assert.equal(buildProductPage(TEMPLATE, view, "sin-categoria", ORIGIN), null);
  // Un catálogo roto no rompe la portada: se sirve sin productos.
  for (const broken of [null, {}, { categories: "x", products: [] }, { categories: [{ id: 5 }], products: [] }]) {
    const empty = readCatalog(broken);
    assert.equal(empty.products.length, 0);
    assert.match(buildHomePage(TEMPLATE, empty, ORIGIN, {}), /<title>/);
  }
  // La plantilla sin rellenar sirve de respaldo en /p/ y /c/.
  assert.match(plainPage(TEMPLATE, true), /<base href="\/">/);
});

test("las piezas compartidas dicen lo mismo en el navegador y en el servidor", () => {
  // La primera página del servidor es la de la tienda con su buscador real.
  const { repository } = VIEW;
  const search = new SearchIndex(repository.products, repository.categoriesById);
  const store = runQuery(DEFAULT_QUERY, { repository, searchIndex: search, favorites: new Set() });
  assert.deepEqual(firstPage(repository).items.map((product) => product.id), store.items.map((product) => product.id));
  assert.equal(firstPage(repository, "jabones").total, 2);

  // Etiquetas: singular correcto y nunca «−0 %».
  assert.deepEqual(cardBadges(makeProduct({ id: "a", stock: 1 })), [{ tone: "warning", text: "Queda 1" }]);
  assert.deepEqual(cardBadges(makeProduct({ id: "a", stock: 3 })), [{ tone: "warning", text: "Quedan 3" }]);
  assert.deepEqual(cardBadges(makeProduct({ id: "a", stock: 0, price: 999, compareAt: 1000 })), [{ tone: "sale", text: "Rebaja" }, { tone: "muted", text: "Agotado" }]);
  assert.equal(variantSummary(makeProduct({ id: "a" })), null);
  // Pocas variantes se nombran; muchas se cuentan, con el nombre que les da el negocio.
  const few = makeProduct({ id: "a", variantName: "Tipo", variants: ["A", "B", "C", "D"].map((label) => ({ id: label, label })) });
  assert.deepEqual(variantSummary(few), { kind: "text", text: "Tipo: A, B, C, D" });
  const many = makeProduct({ id: "a", variantName: "Presentación", variants: ["A", "B", "C", "D", "E"].map((label) => ({ id: label, label })) });
  assert.deepEqual(variantSummary(many), { kind: "text", text: "5 presentaciones" });
  // Si las variantes cuestan distinto, la tarjeta anuncia el precio más bajo con «Desde».
  const priced = makeProduct({ id: "a", price: 1700, variants: [{ id: "g", label: "375 ml" }, { id: "c", label: "180 ml", price: 1000 }] });
  assert.match(productCardHtml(priced, { categoryName: "Cocina", photoLoading: "lazy" }), /<p class="price price--s"><span class="price__from">Desde <\/span><span class="price__current">S\/\s10\.00<\/span><\/p>/);
  const colors = variantSummary(makeProduct({ id: "a", variants: [{ id: "r", label: "Rojo", color: "#ff0000" }, { id: "v", label: "Verde", color: "#00ff00" }] }));
  assert.deepEqual(colors, { kind: "dots", label: "2 colores: Rojo, Verde", dots: [{ title: "Rojo", color: "#ff0000" }, { title: "Verde", color: "#00ff00" }] });
  // Los puntos de color llegan del servidor sin color (es estilo); el navegador se lo pone.
  const card = productCardHtml(makeProduct({ id: "a", variants: [{ id: "r", label: "Rojo", color: "#ff0000" }, { id: "v", label: "Verde", color: "#00ff00" }] }), { categoryName: "Cocina", photoLoading: "lazy" });
  assert.match(card, /<ul class="swatch-dots" aria-label="2 colores: Rojo, Verde"><li class="swatch-dots__dot" title="Rojo"><\/li>/);
  assert.equal(card.includes("style="), false, "la política de seguridad no admite estilos en línea");

  // El importe se escribe a mano (el servidor no tiene los datos de es-PE): debe coincidir con Intl.
  const intl = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN", minimumFractionDigits: 2 });
  for (const cents of [0, 5, 99, 100, 1290, 99999, 123456, 100000000, -1290]) {
    assert.equal(formatMoney(cents), intl.format(cents / 100), String(cents));
  }

  // Lo mismo con la valoración: un decimal con punto, y «1 reseña» en singular.
  const decimal = new Intl.NumberFormat("es-PE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  for (const rating of [0, 3, 4.5, 4.7, 4.96, 5]) {
    assert.equal(formatRating(rating), decimal.format(rating), String(rating));
  }
  assert.equal(ratingLabel(4.7, 12), "Valoración 4.7 de 5, 12 reseñas");
  assert.equal(ratingLabel(5, 1), "Valoración 5.0 de 5, 1 reseña");
  assert.equal(ratingLabel(4.25), "Valoración 4.3 de 5");
  const rated = productCardHtml(makeProduct({ id: "a", rating: 4.7, reviews: 1 }), { categoryName: "Cocina", photoLoading: "lazy" });
  assert.match(rated, /<p class="rating" aria-label="Valoración 4\.7 de 5, 1 reseña" role="img">/);
  assert.match(rated, /<span class="rating__value mono" aria-hidden="true">4\.7<\/span><span class="rating__count" aria-hidden="true">\(1\)<\/span>/);
});

test("utilidades de HTML del servidor", () => {
  assert.equal(tag("a", { href: "/p/x?y=1&z=2", hidden: true, title: null, "data-x": "" }, "A&amp;B"), '<a href="/p/x?y=1&amp;z=2" hidden data-x="">A&amp;B</a>');
  assert.equal(tag("img", { src: "a.webp", alt: "" }), '<img src="a.webp" alt="">');
  const html = '<section class="showcase" data-showcase><ul data-showcase-list></ul></section>';
  assert.equal(setBooleanAttribute(html, "data-showcase", "hidden", true), '<section class="showcase" data-showcase hidden><ul data-showcase-list></ul></section>');
  assert.equal(setBooleanAttribute('<ul data-chips hidden>', "data-chips", "hidden", false), "<ul data-chips>");
  assert.equal(setBooleanAttribute('<ul data-chips hidden>', "data-chips", "hidden", true), "<ul data-chips hidden>", "no lo duplica");
  assert.equal(setBooleanAttribute("<p>nada</p>", "data-chips", "hidden", true), "<p>nada</p>");
});

test("la página de categoría tiene su título, h1, migas de pan y solo sus productos", () => {
  const html = /** @type {string} */ (buildCategoryPage(TEMPLATE, VIEW, "jabones", ORIGIN));
  assert.match(html, /<title>Jabones y baño en Lima \| Núa<\/title>/);
  assert.match(html, /<!--ssr:h1-->Jabones y baño<!--\/ssr:h1-->/);
  assert.match(html, /<base href="\/">/);
  assert.match(html, /2 productos de jabón en barra y gel de ducha\. Desde S\/ 15\.90\./);
  assert.equal(html.includes("/p/toalla\""), false);
  const types = jsonLd(html).map((data) => data["@type"]);
  assert.deepEqual(types, ["CollectionPage", "BreadcrumbList", "ItemList"]);
  assert.equal(buildCategoryPage(TEMPLATE, VIEW, "vacia", ORIGIN), null, "una categoría vacía no tiene página");
  assert.equal(buildCategoryPage(TEMPLATE, VIEW, "no-existe", ORIGIN), null);
  // Lo que verá el cliente con la categoría elegida: sin escaparate, con su ficha y su departamento marcado.
  assert.match(html, /<section[^>]*\sdata-showcase hidden>/);
  assert.match(html, /data-active-chips><li><button class="chip" type="button" aria-label="Quitar filtro: Jabones y baño">Jabones y baño<span class="chip__x" aria-hidden="true">×<\/span><\/button><\/li><\/ul>/);
  assert.match(html, /data-filters-active-count>\(1\)<\/span>/);
  assert.match(html, /data-result-count>2 productos<\/p>/);
  assert.match(html, /aria-pressed="true" data-department="jabones">/);
  assert.match(html, /aria-pressed="false" data-department="">Todo/);
  // Una subcategoría marca su departamento y muestra la ruta completa en la ficha.
  const child = /** @type {string} */ (buildCategoryPage(TEMPLATE, VIEW, "jabon-barra", ORIGIN));
  assert.match(child, /aria-pressed="true" data-department="jabones">/);
  assert.match(child, /Quitar filtro: Jabones y baño › Jabón en barra/);
});

test("la página de producto trae Open Graph, precio, migas y relacionados", () => {
  const html = /** @type {string} */ (buildProductPage(TEMPLATE, VIEW, "jabon-cafe", ORIGIN));
  assert.match(html, /<meta property="og:image" content="https:\/\/nua\.pages\.dev\/assets\/productos\/jabon-cafe\/compartir-p002\.jpg">/);
  assert.match(html, /<meta property="og:type" content="product">/);
  assert.match(html, /<title>Jabón de café &lt;120 g&gt; · S\/ 15\.90 \| Núa<\/title>/);
  assert.equal(html.includes("<120 g>"), false, "el nombre no puede romper el HTML");
  const [product, breadcrumb] = jsonLd(html);
  assert.equal(product["@type"], "Product");
  assert.equal(product.sku, "p002");
  assert.equal(product.offers.price, "15.90");
  assert.equal(product.offers.availability, "https://schema.org/InStock");
  assert.equal(product.category, "Jabones y baño › Jabón en barra");
  assert.deepEqual(breadcrumb.itemListElement.map((/** @type {any} */ item) => item.name), ["Inicio", "Jabones y baño", "Jabón en barra", "Jabón de café <120 g>"]);
  assert.match(html, /href="\/p\/gel-coco"/, "relacionado del mismo departamento");
  assert.equal(buildProductPage(TEMPLATE, VIEW, "no-existe", ORIGIN), null);
});

test("las valoraciones de ejemplo no van a los datos estructurados", () => {
  const html = /** @type {string} */ (buildProductPage(TEMPLATE, VIEW, "toalla", ORIGIN));
  const [product] = jsonLd(html);
  assert.equal(product.aggregateRating, undefined);
  assert.equal(product.offers.availability, "https://schema.org/OutOfStock");
});

test("una oferta vencida desaparece del precio y de la tarjeta para compartir", () => {
  const expired = readCatalog({ ...CATALOG, products: [{ ...CATALOG.products[0], saleEndsAt: "2026-11-01" }] }, new Date("2026-11-29T12:00:00Z"));
  const [product] = expired.products;
  assert.equal(product.price, 1890);
  assert.equal(product.compareAt, undefined);
  assert.equal(expired.shareImages.has("jabon-cafe"), false);
  assert.equal(VIEW.shareImages.get("jabon-cafe"), "assets/productos/jabon-cafe/compartir-p002.jpg");
});

test("el mapa del sitio lista portada, categorías con productos, productos con fotos y el libro", () => {
  const xml = buildSitemap(VIEW, ORIGIN);
  assert.match(xml, /xmlns:image=/);
  assert.match(xml, /<loc>https:\/\/nua\.pages\.dev\/c\/jabon-barra<\/loc>/);
  assert.equal(xml.includes("/c/vacia"), false);
  assert.match(xml, /<loc>https:\/\/nua\.pages\.dev\/p\/jabon-cafe<\/loc><priority>0\.6<\/priority><image:image><image:loc>https:\/\/nua\.pages\.dev\/assets\/productos\/jabon-cafe\/a\.webp<\/image:loc>/);
  assert.match(xml, /libro-de-reclamaciones/);
  assert.match(xml, /<loc>https:\/\/nua\.pages\.dev\/privacidad<\/loc>/);
});

test("rutas públicas y rutas internas coinciden", () => {
  assert.equal(productPath("jabón café"), "/p/jab%C3%B3n%20caf%C3%A9");
  assert.equal(categoryPagePath("jabones"), "/c/jabones");
  assert.equal(pathToHash("/p/jabon-cafe"), "#/producto/jabon-cafe");
  assert.equal(pathToHash("/c/jabones/"), "#/?cat=jabones");
  assert.equal(pathToHash("/admin"), null);
  // js/path-boot.js aplica la misma expresión.
  const boot = readFileSync(new URL("../js/path-boot.js", import.meta.url), "utf8");
  assert.ok(boot.includes("/^\\/([pc])\\/([^/]+)\\/?$/"));
});

test("la foto para compartir se anuncia con su tipo real", () => {
  assert.equal(imageType("assets/productos/jabon/a.webp"), "image/webp");
  assert.equal(imageType("assets/productos/jabon/A.JPG"), "image/jpeg");
  assert.equal(imageType("assets/productos/jabon/a.jpeg"), "image/jpeg");
  assert.equal(imageType("assets/productos/jabon/a.png"), "image/png");
  assert.equal(imageType("assets/productos/jabon/sin-extension"), "image/webp");
});

test("textos de categoría en buen español", () => {
  assert.equal(joinSpanish(["a", "b", "c"]), "a, b y c");
  assert.equal(categoryLead({ name: "Toallas", count: 1, children: [], minPrice: null }), "Toallas: 1 producto. Arma tu lista y pide por WhatsApp o paga con Yape.");
  assert.equal(productsIn(VIEW, "jabones").length, 2);
});

test("escapeHtml y shareDescription", () => {
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  assert.equal(shareDescription(VIEW.products[0]), "S/ 15.90 (antes S/ 18.90, −16 %) · Exfolia suave.");
});

test("la CSP de las funciones es la misma que la de _headers", () => {
  const headers = readFileSync(new URL("../_headers", import.meta.url), "utf8");
  const line = headers.split("\n").find((text) => text.trim().startsWith("Content-Security-Policy:"));
  assert.equal(line?.trim().replace("Content-Security-Policy: ", ""), CONTENT_SECURITY_POLICY);
});

test("las funciones responden la página o redirigen a la portada", async () => {
  const env = {
    ASSETS: {
      fetch: async (/** @type {URL} */ url) => {
        const path = new URL(url).pathname;
        if (path === "/") {
          return new Response(TEMPLATE);
        }
        if (path === "/data/catalogo.json") {
          return new Response(JSON.stringify(CATALOG));
        }
        return new Response(JSON.stringify({ whatsapp: "51916669004" }));
      },
    },
  };
  const product = await productFunction({ request: new Request(`${ORIGIN}/p/jabon-cafe`), env, params: { slug: "jabon-cafe" } });
  assert.equal(product.status, 200);
  assert.equal(product.headers.get("Content-Security-Policy"), CONTENT_SECURITY_POLICY);
  assert.match(await product.text(), /"@type":"Product"/);

  const missing = await productFunction({ request: new Request(`${ORIGIN}/p/x`), env, params: { slug: "x" } });
  assert.equal(missing.status, 302);

  const category = await categoryFunction({ request: new Request(`${ORIGIN}/c/toallas`), env, params: { id: "toallas" } });
  assert.match(await category.text(), /<title>Toallas en Lima \| Núa<\/title>/);

  const home = await homeFunction({ request: new Request(`${ORIGIN}/`), env, next: async () => new Response("fallback") });
  const homeHtml = await home.text();
  assert.match(homeHtml, /"@type":"OnlineStore"/);
  // Sin dominio propio ni código de Google, la tienda se presenta con la dirección de la visita y sin etiqueta de verificación.
  assert.match(homeHtml, /<link rel="canonical" href="https:\/\/nua\.pages\.dev\/">/);
  assert.equal(homeHtml.includes("google-site-verification"), false);
});

test("con dominio propio y código de Google, las páginas se presentan con esa dirección", async () => {
  const code = "AbC123_def-456ghiJKL789mnoPQR012stuVWX345yz";
  /** @type {string[]} */
  const asked = [];
  const env = {
    ASSETS: {
      fetch: async (/** @type {URL} */ url) => {
        asked.push(String(url));
        const path = new URL(url).pathname;
        if (path === "/") {
          return new Response(TEMPLATE);
        }
        if (path === "/data/catalogo.json") {
          return new Response(JSON.stringify(CATALOG));
        }
        return new Response(JSON.stringify({ whatsapp: "51916669004", site: { url: "https://nua.pe/", googleVerification: `<meta name="google-site-verification" content="${code}" />` } }));
      },
    },
  };

  // La visita llega por la dirección de Cloudflare; lo que se escribe en la página es el dominio propio.
  const home = await (await homeFunction({ request: new Request(`${ORIGIN}/`), env, next: async () => new Response("fallback") })).text();
  assert.match(home, /<link rel="canonical" href="https:\/\/nua\.pe\/">/);
  assert.match(home, /<meta property="og:url" content="https:\/\/nua\.pe\/">/);
  assert.match(home, /<meta property="og:image" content="https:\/\/nua\.pe\/assets\/img\/compartir-tienda\.jpg">/);
  assert.match(home, new RegExp(`<meta name="google-site-verification" content="${code}">`));
  assert.equal(home.includes("nua.pages.dev"), false, "en la portada no queda ninguna dirección de Cloudflare");

  const product = await (await productFunction({ request: new Request(`${ORIGIN}/p/jabon-cafe`), env, params: { slug: "jabon-cafe" } })).text();
  assert.match(product, /<link rel="canonical" href="https:\/\/nua\.pe\/p\/jabon-cafe">/);
  assert.equal(product.includes("google-site-verification"), false, "la etiqueta de Google va solo en la portada");

  const category = await (await categoryFunction({ request: new Request(`${ORIGIN}/c/toallas`), env, params: { id: "toallas" } })).text();
  assert.match(category, /<link rel="canonical" href="https:\/\/nua\.pe\/c\/toallas">/);

  const sitemap = await (await sitemapFunction({ request: new Request(`${ORIGIN}/sitemap.xml`), env })).text();
  assert.match(sitemap, /<loc>https:\/\/nua\.pe\/p\/jabon-cafe<\/loc>/);
  assert.equal(sitemap.includes("nua.pages.dev"), false);

  const robots = await (await robotsFunction({ request: new Request(`${ORIGIN}/robots.txt`), env })).text();
  assert.match(robots, /^Sitemap: https:\/\/nua\.pe\/sitemap\.xml$/m);
  assert.match(robots, /^Disallow: \/admin$/m);

  // Los archivos se siguen leyendo de donde llegó la visita: el dominio propio podría no estar listo todavía.
  assert.ok(asked.every((url) => url.startsWith(ORIGIN)), asked.join(", "));
});

test("una dirección mal formada no rompe el enrutador ni el servidor", async () => {
  assert.equal(decodeUriPart("jab%C3%B3n"), "jabón");
  assert.equal(decodeUriPart("%E0%A4%A"), null);
  assert.equal(decodeUriPart("100%"), null);
  // Un enlace cortado por una app de mensajería: se muestra el catálogo.
  assert.equal(parseHash("#/producto/%E0%A4%A").name, "catalog");
  const route = parseHash("#/producto/jab%C3%B3n-de-caf%C3%A9");
  assert.equal(route.name, "product");
  assert.equal(route.name === "product" ? route.slug : "", "jabón-de-café");
});
