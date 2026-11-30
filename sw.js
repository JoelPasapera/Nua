// @ts-check
/// <reference lib="webworker" />

/**
 * @file Service worker: funcionamiento sin conexión.
 * Responsabilidad única: guardar en caché la tienda y servirla cuando no hay red.
 *
 * Estrategias:
 *   - Navegación y catálogo: red primero; sin red, la copia guardada.
 *   - Panel de administración: siempre red, nunca caché.
 *   - Catálogo, código y estilos: copia guardada al instante y actualización en
 *     segundo plano (stale-while-revalidate). La próxima visita ya tiene lo nuevo.
 *   - Imágenes y fuentes: caché primero (no cambian; si cambian, cambia su nombre).
 *
 * Para forzar que todos los clientes descarguen todo de nuevo, sube VERSION.
 */

const sw = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));

const VERSION = "v19";
const SHELL_CACHE = `nua-shell-${VERSION}`;
const MEDIA_CACHE = `nua-media-${VERSION}`;

/** Lo mínimo para arrancar sin red; el resto se guarda al usarse. */
// Sin "index.html": Cloudflare Pages lo redirige a "/" (URL limpias) y una redirección
// hace fallar la instalación entera. La portada se guarda como "./".
const SHELL_FILES = ["./", "data/catalogo.json", "data/tienda.json", "assets/img/favicon.svg", "manifest.webmanifest"];

/** Límite de imágenes guardadas, para no llenar el almacenamiento del teléfono. */
const MEDIA_LIMIT = 300;

sw.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_FILES)).then(() => sw.skipWaiting()),
  );
});

sw.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith("nua-") && key !== SHELL_CACHE && key !== MEDIA_CACHE)
          .map((key) => caches.delete(key)),
      ))
      .then(() => sw.clients.claim()),
  );
});

/**
 * @param {Request} request
 * @returns {boolean}
 */
function isMedia(request) {
  return request.destination === "image" || request.destination === "font";
}

/**
 * Red primero; sin red, la copia guardada. Se usa para las páginas y para el
 * catálogo, que cambia cada vez que se guarda desde el panel.
 * @param {Request} request
 * @param {string} [fallbackKey]  Copia a usar si esa petición nunca se guardó.
 * @returns {Promise<Response>}
 */
async function networkFirst(request, fallbackKey) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request, { cache: "no-cache" });
    if (response.ok) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = (await cache.match(request, { ignoreSearch: true }))
      ?? (fallbackKey === undefined ? undefined : await cache.match(fallbackKey));
    return cached ?? Response.error();
  }
}

/**
 * El panel de administración siempre va a la red: nunca debe editar una copia vieja.
 * @param {URL} url
 * @returns {boolean}
 */
function isAdmin(url) {
  // Cloudflare Pages sirve el panel en /admin (sin .html).
  return url.pathname.endsWith("/admin.html") || url.pathname.endsWith("/admin") || url.pathname.includes("/js/admin/") || url.pathname.endsWith("/css/admin.css");
}

/**
 * Responde con la copia guardada y la renueva en segundo plano.
 * @param {Request} request
 * @param {ExtendableEvent} event
 * @returns {Promise<Response>}
 */
async function staleWhileRevalidate(request, event) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });

  const refresh = fetch(request)
    .then(async (response) => {
      if (response.ok) {
        await cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => null);

  if (cached !== undefined) {
    event.waitUntil(refresh);
    return cached;
  }

  const fresh = await refresh;
  return fresh ?? Response.error();
}

/**
 * Caché primero, con límite de entradas (se descartan las más antiguas).
 * @param {Request} request
 * @returns {Promise<Response>}
 */
async function cacheFirst(request) {
  const cache = await caches.open(MEDIA_CACHE);
  const cached = await cache.match(request);
  if (cached !== undefined) {
    return cached;
  }

  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(request, response.clone());
      const keys = await cache.keys();
      if (keys.length > MEDIA_LIMIT) {
        await cache.delete(keys[0]);
      }
    }
    return response;
  } catch {
    return Response.error();
  }
}

sw.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Solo GET del propio sitio; lo demás pasa sin tocar.
  if (request.method !== "GET" || url.origin !== sw.location.origin) {
    return;
  }

  // Panel y API de pagos: siempre a la red, sin caché.
  if (isAdmin(url) || url.pathname.includes("/api/")) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, "./"));
    return;
  }

  // Catálogo y datos de la tienda (WhatsApp, Yape): siempre la versión más nueva si hay red.
  if (url.pathname.endsWith("/data/catalogo.json") || url.pathname.endsWith("/data/tienda.json")) {
    event.respondWith(networkFirst(request));
    return;
  }

  if (isMedia(request)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(request, event));
});
