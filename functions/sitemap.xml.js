// @ts-check

/**
 * @file GET /sitemap.xml (Cloudflare Pages Function).
 * Responsabilidad única: entregar el mapa del sitio siempre al día con el
 * catálogo publicado (portada, categorías, productos y sus fotos).
 */

import { buildSitemap } from "../server/sitemap.js";
import { loadCatalogView } from "../server/site-assets.js";

/**
 * @param {{ request: Request, env: import("../server/site-assets.js").AssetsEnv }} context
 * @returns {Promise<Response>}
 */
export async function onRequestGet(context) {
  const origin = new URL(context.request.url).origin;
  const view = await loadCatalogView(context.env, origin);
  return new Response(buildSitemap(view, origin), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
