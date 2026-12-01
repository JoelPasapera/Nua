// @ts-check

/**
 * @file GET / (Cloudflare Pages Function).
 * Responsabilidad única: servir la portada con sus metadatos, los datos
 * estructurados de la tienda y lo primero que se ve (departamentos, escaparate
 * y primera página de productos) ya escrito en el HTML, para que Google lea la
 * tienda aunque no ejecute el JavaScript y para que el cliente la vea al instante.
 * Si algo falla, sirve index.html tal cual: la tienda nunca se cae por esto.
 */

import { buildHomePage } from "../server/store-page.js";
import { contactFrom, loadCatalogView, loadStoreSettings, loadTemplate, publicOrigin, storeFrom } from "../server/site-assets.js";
import { htmlHeaders } from "../server/security-headers.js";

/**
 * @param {{ request: Request, env: import("../server/site-assets.js").AssetsEnv, next: () => Promise<Response> }} context
 * @returns {Promise<Response>}
 */
export async function onRequestGet(context) {
  const origin = new URL(context.request.url).origin;
  try {
    const [template, view, settings] = await Promise.all([
      loadTemplate(context.env, origin),
      loadCatalogView(context.env, origin),
      loadStoreSettings(context.env, origin),
    ]);
    if (template === null) {
      return context.next();
    }
    const store = storeFrom(settings);
    return new Response(buildHomePage(template, view, publicOrigin(store, origin), contactFrom(settings), store), { headers: htmlHeaders(300) });
  } catch (error) {
    // Un dato inesperado no puede dejar la portada en blanco: se entrega el archivo estático.
    console.error("[portada]", error);
    return context.next();
  }
}
