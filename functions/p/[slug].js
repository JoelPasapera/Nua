// @ts-check

/**
 * @file GET /p/<slug> (Cloudflare Pages Function).
 * Responsabilidad única: servir la página de un producto: la tienda completa con
 * el título, la foto y el precio en el HTML (para Google y para las vistas
 * previas de WhatsApp y Facebook). Al cargar, la tienda abre la ficha del producto.
 * Producto borrado o enlace mal copiado → portada.
 */

import { buildProductPage, plainPage } from "../../server/store-page.js";
import { loadCatalogView, loadStoreSettings, loadTemplate, publicOrigin, storeFrom } from "../../server/site-assets.js";
import { htmlHeaders } from "../../server/security-headers.js";
import { decodeUriPart } from "../../js/lib/uri.js";

/**
 * @param {{ request: Request, env: import("../../server/site-assets.js").AssetsEnv, params: { slug?: string | string[] } }} context
 * @returns {Promise<Response>}
 */
export async function onRequestGet(context) {
  const origin = new URL(context.request.url).origin;
  // Un enlace mal copiado ("%E0%A4") no se puede decodificar: va a la portada, sin error.
  const slug = decodeUriPart(String(context.params.slug ?? ""));
  const [template, view, settings] = await Promise.all([
    loadTemplate(context.env, origin),
    loadCatalogView(context.env, origin),
    loadStoreSettings(context.env, origin),
  ]);
  if (template === null || slug === null) {
    return Response.redirect(`${origin}/`, 302);
  }

  /** @type {string | null} */
  let html;
  try {
    const store = storeFrom(settings);
    html = buildProductPage(template, view, slug, publicOrigin(store, origin), store);
  } catch (error) {
    // La tienda sigue funcionando con la plantilla sin rellenar: el JavaScript abre la ficha.
    console.error("[producto]", error);
    return new Response(plainPage(template, true), { headers: htmlHeaders(60) });
  }
  if (html === null) {
    return Response.redirect(`${origin}/`, 302);
  }
  // Cinco minutos de caché: un cambio de precio se refleja pronto.
  return new Response(html, { headers: htmlHeaders(300) });
}
