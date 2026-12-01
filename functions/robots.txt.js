// @ts-check

/**
 * @file GET /robots.txt (Cloudflare Pages Function).
 * Responsabilidad única: permitir a los buscadores leer la tienda, apartar el
 * panel y la API, y señalar el mapa del sitio con su dirección completa.
 */

import { loadStoreSettings, publicOrigin, storeFrom } from "../server/site-assets.js";

/**
 * @param {{ request: Request, env: import("../server/site-assets.js").AssetsEnv }} context
 * @returns {Promise<Response>}
 */
export async function onRequestGet(context) {
  const requestOrigin = new URL(context.request.url).origin;
  // Con dominio propio, el mapa del sitio se anuncia con esa dirección.
  const origin = publicOrigin(storeFrom(await loadStoreSettings(context.env, requestOrigin)), requestOrigin);
  const body = ["User-agent: *", "Disallow: /admin", "Disallow: /api/", `Sitemap: ${origin}/sitemap.xml`, ""].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" } });
}
