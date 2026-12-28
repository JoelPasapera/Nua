// @ts-check

/**
 * @file Lectura de los archivos publicados desde una función.
 * Responsabilidad única: traer index.html, el catálogo y los datos de la tienda
 * a través del enlace ASSETS de Cloudflare Pages (sirve los archivos estáticos
 * sin volver a pasar por las funciones).
 */

import { readCatalog } from "./catalog-view.js";
import { parseSettings } from "../js/data/store-settings.js";

/** @typedef {{ ASSETS: { fetch: (input: Request | string | URL) => Promise<Response> } }} AssetsEnv */
/** @typedef {import("./catalog-view.js").CatalogView} CatalogView */
/** @typedef {import("./store-page.js").StoreContact} StoreContact */
/** @typedef {import("../js/data/store-settings.js").StoreSettings} StoreSettings */

/**
 * @param {AssetsEnv} env
 * @param {string} origin
 * @param {string} path
 * @returns {Promise<unknown>}  null si no se pudo leer.
 */
async function fetchJson(env, origin, path) {
  try {
    const response = await env.ASSETS.fetch(new URL(path, origin));
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/**
 * index.html publicado (la plantilla de todas las páginas de la tienda).
 * Se pide "/" porque Cloudflare redirige /index.html a la raíz.
 * @param {AssetsEnv} env
 * @param {string} origin
 * @returns {Promise<string | null>}
 */
export async function loadTemplate(env, origin) {
  try {
    const response = await env.ASSETS.fetch(new URL("/", origin));
    return response.ok ? await response.text() : null;
  } catch {
    return null;
  }
}

/**
 * @param {AssetsEnv} env
 * @param {string} origin
 * @returns {Promise<CatalogView>}
 */
export async function loadCatalogView(env, origin) {
  return readCatalog(await fetchJson(env, origin, "/data/catalogo.json"));
}

/**
 * Datos públicos de la tienda (data/tienda.json); objeto vacío si falta.
 * @param {AssetsEnv} env
 * @param {string} origin
 * @returns {Promise<Record<string, unknown>>}
 */
export async function loadStoreSettings(env, origin) {
  const data = await fetchJson(env, origin, "/data/tienda.json");
  return typeof data === "object" && data !== null ? /** @type {Record<string, unknown>} */ (data) : {};
}

/**
 * Los datos de la tienda ya validados, con la misma lectura tolerante que usa
 * la tienda (js/data/store-settings.js): lo que falte toma su valor por defecto.
 * @param {Record<string, unknown>} settings  Lo que devolvió loadStoreSettings().
 * @returns {StoreSettings}
 */
export function storeFrom(settings) {
  return parseSettings(settings);
}

/**
 * Máximo de unidades por línea que fija la tienda en sus datos publicados, para
 * que el servidor acepte lo mismo que la tienda deja armar. Si los datos no se
 * pueden leer vale el de fábrica: un tropiezo al leerlos no debe impedir un pedido.
 * @param {AssetsEnv} env
 * @param {string} origin
 * @returns {Promise<number>}
 */
export async function loadMaxPerLine(env, origin) {
  return storeFrom(await loadStoreSettings(env, origin)).limits.maxPerLine;
}

/**
 * Dirección con la que la tienda se presenta ante buscadores y redes sociales
 * (enlace canónico, mapa del sitio, vistas previas): la que el dueño fijó en el
 * panel al poner su dominio propio o, si no fijó ninguna, la de la visita.
 *
 * Los archivos se siguen leyendo con la dirección de la visita: esta solo
 * decide qué dirección se escribe en las páginas.
 * @param {StoreSettings} store
 * @param {string} requestOrigin  "https://nua-oficial.pages.dev"
 * @returns {string}  Sin barra final.
 */
export function publicOrigin(store, requestOrigin) {
  return store.site.url === "" ? requestOrigin : store.site.url;
}

/**
 * Contacto para los datos estructurados.
 * @param {Record<string, unknown>} settings
 * @returns {StoreContact}
 */
export function contactFrom(settings) {
  return typeof settings.whatsapp === "string" ? { whatsapp: settings.whatsapp } : {};
}
