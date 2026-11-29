// @ts-check

/**
 * @file GET / (Cloudflare Pages Function).
 * Responsabilidad única: servir la portada con sus metadatos, datos
 * estructurados y una primera cuadrícula de productos con enlaces reales,
 * para que Google la entienda aunque no ejecute el JavaScript.
 * Si algo falla, sirve index.html tal cual: la tienda nunca se cae por esto.
 */

import { buildHomePage } from "../server/store-page.js";
import { contactFrom, loadCatalogView, loadStoreSettings, loadTemplate } from "../server/site-assets.js";
import { htmlHeaders } from "../server/security-headers.js";

/**
 * @param {{ request: Request, env: import("../server/site-assets.js").AssetsEnv, next: () => Promise<Response> }} context
 * @returns {Promise<Response>}
 */
export async function onRequestGet(context) {
  const origin = new URL(context.request.url).origin;
  const [template, view, settings] = await Promise.all([
    loadTemplate(context.env, origin),
    loadCatalogView(context.env, origin),
    loadStoreSettings(context.env, origin),
  ]);
  if (template === null) {
    return context.next();
  }
  return new Response(buildHomePage(template, view, origin, contactFrom(settings)), { headers: htmlHeaders(300) });
}
