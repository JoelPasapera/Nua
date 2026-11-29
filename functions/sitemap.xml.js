// @ts-check

/**
 * @file GET /sitemap.xml (Cloudflare Pages Function).
 * Responsabilidad única: listar para los buscadores la portada y la página de
 * cada producto, siempre al día con el catálogo publicado.
 */

import { buildSitemap } from "../server/product-page.js";

/**
 * @param {{ request: Request, env: { ASSETS: { fetch: (input: Request | string | URL) => Promise<Response> } } }} context
 * @returns {Promise<Response>}
 */
export async function onRequestGet(context) {
  const origin = new URL(context.request.url).origin;
  const catalogResponse = await context.env.ASSETS.fetch(new URL("/data/catalogo.json", origin));
  const catalog = catalogResponse.ok ? await catalogResponse.json() : null;
  return new Response(buildSitemap(catalog, origin), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
