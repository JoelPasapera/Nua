// @ts-check

/**
 * @file Pruebas del SEO: páginas generadas en el servidor (portada, categoría y
 * producto), datos estructurados, mapa del sitio y cabeceras de seguridad.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { readCatalog, productsIn } from "../server/catalog-view.js";
import { buildCategoryPage, buildHomePage, buildProductPage, replaceBetween } from "../server/store-page.js";
import { buildSitemap } from "../server/sitemap.js";
import { escapeHtml, shareDescription } from "../server/product-page.js";
import { CONTENT_SECURITY_POLICY } from "../server/security-headers.js";
import { onRequestGet as productFunction } from "../functions/p/[slug].js";
import { onRequestGet as categoryFunction } from "../functions/c/[id].js";
import { onRequestGet as homeFunction } from "../functions/index.js";
import { categoryPagePath, pathToHash, productPath } from "../js/core/router.js";
import { categoryLead, joinSpanish } from "../js/domain/seo-text.js";

const ORIGIN = "https://nua.pages.dev";
const TEMPLATE = readFileSync(new URL("../index.html", import.meta.url), "utf8");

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
      id: "p002", slug: "jabon-cafe", name: "Jabón de café <120 g>", price: 1590, compareAt: 1890, stock: 4, brand: "Núa",
      category: "jabon-barra", description: "Exfolia suave. Hecho a mano en Lima.",
      images: ["assets/productos/jabon-cafe/a.webp"], thumbnail: "assets/productos/jabon-cafe/a-min.webp",
      shareImage: "assets/productos/jabon-cafe/compartir-p002.jpg",
    },
    { id: "p003", slug: "gel-coco", name: "Gel de coco", price: 2190, stock: 10, category: "gel", images: ["assets/productos/gel/a.webp"] },
    { id: "p004", slug: "toalla", name: "Toalla", price: 3990, stock: 0, category: "toallas", images: ["assets/productos/toalla/a.webp"], rating: 5, reviews: 12 },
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
  for (const marker of ["<!-- seo:base -->", "<!-- seo:start -->", "<!-- seo:end -->", "<!--ssr:h1-->", "<!--/ssr:h1-->", "<!--ssr:lead-->", "<!--/ssr:lead-->", "<!--ssr:grid-->", "<!--ssr:footer-->"]) {
    assert.ok(TEMPLATE.includes(marker), marker);
  }
  // Enlace permanente al Libro de Reclamaciones (Ley 32495).
  assert.match(TEMPLATE, /href="libro-de-reclamaciones"/);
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
  const expired = readCatalog({ products: [{ ...CATALOG.products[0], saleEndsAt: "2026-11-01" }] }, new Date("2026-11-29T12:00:00Z"));
  const [product] = expired.products;
  assert.equal(product.price, 1890);
  assert.equal(product.compareAt, undefined);
  assert.equal(product.shareImage, undefined);
});

test("el mapa del sitio lista portada, categorías con productos, productos con fotos y el libro", () => {
  const xml = buildSitemap(VIEW, ORIGIN);
  assert.match(xml, /xmlns:image=/);
  assert.match(xml, /<loc>https:\/\/nua\.pages\.dev\/c\/jabon-barra<\/loc>/);
  assert.equal(xml.includes("/c/vacia"), false);
  assert.match(xml, /<loc>https:\/\/nua\.pages\.dev\/p\/jabon-cafe<\/loc><priority>0\.6<\/priority><image:image><image:loc>https:\/\/nua\.pages\.dev\/assets\/productos\/jabon-cafe\/a\.webp<\/image:loc>/);
  assert.match(xml, /libro-de-reclamaciones/);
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

test("textos de categoría en buen español", () => {
  assert.equal(joinSpanish(["a", "b", "c"]), "a, b y c");
  assert.equal(categoryLead({ name: "Toallas", count: 1, children: [], minPrice: null }), "Toallas: 1 producto. Arma tu lista y pide por WhatsApp o paga con Yape.");
  assert.equal(productsIn(VIEW, "jabones").length, 2);
});

test("escapeHtml y shareDescription", () => {
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  assert.equal(shareDescription(/** @type {any} */ (CATALOG.products[0])), "S/ 15.90 (antes S/ 18.90, −16 %) · Exfolia suave.");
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
  assert.match(await home.text(), /"@type":"OnlineStore"/);
});
