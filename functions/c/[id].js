// @ts-check

/**
 * @file GET /c/<id> (Cloudflare Pages Function).
 * Responsabilidad única: servir la página de una categoría (título, entradilla,
 * migas de pan y sus productos) para que se pueda encontrar en Google, p. ej.
 * «jabones artesanales en Lima». Categoría inexistente o vacía → portada.
 */

import { buildCategoryPage, plainPage } from "../../server/store-page.js";
import { loadCatalogView, loadStoreSettings, loadTemplate, publicOrigin, storeFrom } from "../../server/site-assets.js";
import { htmlHeaders } from "../../server/security-headers.js";
import { decodeUriPart } from "../../js/lib/uri.js";

/**
 * @param {{ request: Request, env: import("../../server/site-assets.js").AssetsEnv, params: { id?: string | string[] } }} context
 * @returns {Promise<Response>}
 */
export async function onRequestGet(context) {
  const origin = new URL(context.request.url).origin;
  // Un enlace mal copiado ("%E0%A4") no se puede decodificar: va a la portada, sin error.
  const id = decodeUriPart(String(context.params.id ?? ""));
  const [template, view, settings] = await Promise.all([
    loadTemplate(context.env, origin),
    loadCatalogView(context.env, origin),
    loadStoreSettings(context.env, origin),
  ]);
  if (template === null || id === null) {
    return Response.redirect(`${origin}/`, 302);
  }

  /** @type {string | null} */
  let html;
  try {
    const store = storeFrom(settings);
    html = buildCategoryPage(template, view, id, publicOrigin(store, origin), store);
  } catch (error) {
    // La tienda sigue funcionando con la plantilla sin rellenar: el JavaScript aplica la categoría.
    console.error("[categoría]", error);
    return new Response(plainPage(template, true), { headers: htmlHeaders(60) });
  }
  if (html === null) {
    return Response.redirect(`${origin}/`, 302);
  }
  return new Response(html, { headers: htmlHeaders(300) });
}
