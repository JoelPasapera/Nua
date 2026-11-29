// @ts-check

/**
 * @file GET /p/<slug> (Cloudflare Pages Function).
 * Responsabilidad única: servir la página para compartir de un producto, con
 * su foto, nombre y precio en el HTML (para las vistas previas de WhatsApp y
 * Facebook), que lleva al cliente a la ficha dentro de la tienda.
 */

import { buildProductPage, findProduct, productPagePolicy } from "../../server/product-page.js";

/**
 * @typedef {Object} SlugContext
 * @property {Request} request
 * @property {{ ASSETS: { fetch: (input: Request | string | URL) => Promise<Response> } }} env
 * @property {{ slug?: string | string[] }} params
 */

/**
 * @param {SlugContext} context
 * @returns {Promise<Response>}
 */
export async function onRequestGet(context) {
  const { request, env, params } = context;
  const origin = new URL(request.url).origin;
  const slug = decodeURIComponent(String(params.slug ?? ""));

  const catalogResponse = await env.ASSETS.fetch(new URL("/data/catalogo.json", origin));
  const product = catalogResponse.ok ? findProduct(await catalogResponse.json(), slug) : null;
  if (product === null) {
    // Producto borrado o enlace mal copiado: a la portada de la tienda.
    return Response.redirect(`${origin}/`, 302);
  }

  return new Response(buildProductPage(product, origin), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      // Cinco minutos de caché: un cambio de precio se refleja pronto.
      "Cache-Control": "public, max-age=300",
      // _headers no se aplica a las funciones: la política va aquí, con huellas del script y el estilo.
      "Content-Security-Policy": await productPagePolicy(origin, product.slug),
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    },
  });
}
