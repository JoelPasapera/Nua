// @ts-check

/**
 * @file Pruebas de la página para compartir (/p/<slug>) y el mapa del sitio.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { buildProductPage, buildSitemap, escapeHtml, findProduct, shareDescription } from "../server/product-page.js";
import { onRequestGet as productPage } from "../functions/p/[slug].js";

const CATALOG = {
  products: [
    {
      slug: "jabon-cafe", name: "Jabón de café <120 g>", price: 1590, compareAt: 1890, stock: 4, brand: "Núa",
      description: "Exfolia suave. Hecho a mano en Lima.", images: ["assets/productos/jabon-cafe/a.webp"],
      shareImage: "assets/productos/jabon-cafe/compartir-p002.jpg",
    },
    { slug: "toalla", name: "Toalla", price: 3990, stock: 0, images: ["assets/productos/toalla/a.webp"] },
  ],
};

test("escapeHtml neutraliza etiquetas y comillas", () => {
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
});

test("shareDescription incluye precio, oferta, stock y la primera frase", () => {
  assert.equal(shareDescription(/** @type {any} */ (CATALOG.products[0])), "S/ 15.90 (antes S/ 18.90, −16 %) · Exfolia suave.");
  assert.equal(shareDescription(/** @type {any} */ (CATALOG.products[1])), "S/ 39.90 · Agotado por ahora");
});

test("buildProductPage trae Open Graph, datos de producto y redirección a la ficha", () => {
  const product = findProduct(CATALOG, "jabon-cafe");
  assert.ok(product !== null);
  const html = buildProductPage(product, "https://nua.pages.dev");
  assert.match(html, /<meta property="og:image" content="https:\/\/nua\.pages\.dev\/assets\/productos\/jabon-cafe\/compartir-p002\.jpg">/);
  assert.match(html, /<meta property="og:image:type" content="image\/jpeg">/);
  assert.match(html, /<meta property="og:title" content="Jabón de café &lt;120 g&gt; · Núa">/);
  assert.match(html, /"price":"15\.90"/);
  assert.match(html, /"availability":"https:\/\/schema\.org\/InStock"/);
  assert.match(html, /location\.replace\("https:\/\/nua\.pages\.dev\/#\/producto\/jabon-cafe"\)/);
  // El nombre con "<" no puede romper el HTML ni el JSON-LD.
  assert.equal(html.includes("<120 g>"), false);

  const noCard = buildProductPage(/** @type {any} */ (findProduct(CATALOG, "toalla")), "https://nua.pages.dev");
  assert.match(noCard, /og:image" content="https:\/\/nua\.pages\.dev\/assets\/productos\/toalla\/a\.webp"/);
  assert.match(noCard, /OutOfStock/);
});

test("buildSitemap lista la portada y cada producto", () => {
  const xml = buildSitemap(CATALOG, "https://nua.pages.dev");
  assert.match(xml, /<loc>https:\/\/nua\.pages\.dev\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/nua\.pages\.dev\/p\/jabon-cafe<\/loc>/);
  assert.equal((xml.match(/<url>/g) ?? []).length, 3);
});

test("la función /p/<slug> responde la página o redirige a la portada", async () => {
  const env = { ASSETS: { fetch: async () => new Response(JSON.stringify(CATALOG)) } };
  const ok = await productPage({ request: new Request("https://nua.pages.dev/p/jabon-cafe"), env, params: { slug: "jabon-cafe" } });
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get("Content-Type") ?? "", /text\/html/);
  assert.match(await ok.text(), /og:title/);

  const missing = await productPage({ request: new Request("https://nua.pages.dev/p/borrado"), env, params: { slug: "borrado" } });
  assert.equal(missing.status, 302);
  assert.equal(missing.headers.get("Location"), "https://nua.pages.dev/");
});

test("la CSP de /p/<slug> autoriza exactamente su script y su estilo, y nada más", async () => {
  const { createHash } = await import("node:crypto");
  const { productPagePolicy } = await import("../server/product-page.js");
  const html = buildProductPage(/** @type {any} */ (CATALOG.products[0]), "https://nua.pages.dev");
  const policy = await productPagePolicy("https://nua.pages.dev", "jabon-cafe");

  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
  const style = /<style>([\s\S]*?)<\/style>/.exec(html)?.[1] ?? "";
  const hash = (text) => createHash("sha256").update(text, "utf8").digest("base64");
  assert.ok(policy.includes(`script-src 'sha256-${hash(script)}'`), "huella del script");
  assert.ok(policy.includes(`style-src 'sha256-${hash(style)}'`), "huella del estilo");
  assert.match(policy, /default-src 'none'/);
  assert.equal(policy.includes("unsafe-inline"), false);

  const env = { ASSETS: { fetch: async () => new Response(JSON.stringify(CATALOG)) } };
  const response = await productPage({ request: new Request("https://nua.pages.dev/p/jabon-cafe"), env, params: { slug: "jabon-cafe" } });
  assert.equal(response.headers.get("Content-Security-Policy"), policy);
});
