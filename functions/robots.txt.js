// @ts-check

/**
 * @file GET /robots.txt (Cloudflare Pages Function).
 * Responsabilidad única: permitir a los buscadores leer la tienda, apartar el
 * panel y la API, y señalar el mapa del sitio con su dirección completa.
 */

/**
 * @param {{ request: Request }} context
 * @returns {Response}
 */
export function onRequestGet(context) {
  const origin = new URL(context.request.url).origin;
  const body = ["User-agent: *", "Disallow: /admin", "Disallow: /api/", `Sitemap: ${origin}/sitemap.xml`, ""].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" } });
}
