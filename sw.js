// @ts-check
/// <reference lib="webworker" />

/**
 * @file Service worker: funcionamiento sin conexión.
 * Responsabilidad única: guardar en caché la tienda y servirla cuando no hay red.
 *
 * Estrategias:
 *   - Navegación y catálogo: red primero; sin red, la copia guardada. Una página
 *     de producto o de categoría que nunca se visitó se abre, sin red, desde la
 *     portada guardada (que ya trae todo el catálogo); cualquier otra muestra
 *     un aviso de «sin conexión».
 *   - Panel de administración: siempre red, nunca caché. Vale para todo lo que
 *     pide una pestaña del panel, también los módulos y estilos que comparte
 *     con la tienda: con una copia vieja de uno solo de ellos, el panel nuevo
 *     no arranca o edita con reglas antiguas.
 *   - Catálogo, código y estilos: copia guardada al instante y actualización en
 *     segundo plano (stale-while-revalidate). La próxima visita ya tiene lo nuevo.
 *   - Imágenes y fuentes: caché primero (no cambian; si cambian, cambia su nombre).
 *
 * Para forzar que todos los clientes descarguen todo de nuevo, sube VERSION.
 */

const sw = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));

const VERSION = "v27";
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

/** Aviso a las páginas abiertas de que el código de la tienda cambió (lo escucha js/update-boot.js). */
const UPDATED_MESSAGE = "nua:actualizada";

/**
 * Al activarse: borra las cachés de versiones anteriores, toma el control de
 * las páginas abiertas y, si reemplaza a una versión anterior, les avisa.
 *
 * El aviso sirve para que la página se recargue una vez: mientras la atendía
 * la versión anterior pudo recibir HTML nuevo con módulos viejos. El navegador
 * guarda el mensaje hasta que la página puede oírlo, así que no se pierde
 * aunque este service worker se active antes de que arranque su JavaScript.
 * @returns {Promise<void>}
 */
async function takeOver() {
  const keys = await caches.keys();
  const outdated = keys.filter((key) => key.startsWith("nua-") && key !== SHELL_CACHE && key !== MEDIA_CACHE);
  await Promise.all(outdated.map((key) => caches.delete(key)));
  await sw.clients.claim();

  const replacesOlderVersion = outdated.length > 0;
  if (!replacesOlderVersion) {
    return;
  }
  for (const client of await sw.clients.matchAll({ type: "window" })) {
    client.postMessage({ type: UPDATED_MESSAGE });
  }
}

sw.addEventListener("activate", (event) => {
  event.waitUntil(takeOver());
});

/**
 * @param {Request} request
 * @returns {boolean}
 */
function isMedia(request) {
  return request.destination === "image" || request.destination === "font";
}

/**
 * La dirección sin sus parámetros: la clave con la que se guarda una página o el catálogo.
 * Los parámetros (?fbclid=…, ?pago=…, ?t=…) no cambian lo que devuelve el
 * servidor; guardarlos crearía una copia nueva por cada enlace distinto.
 * @param {string} href
 * @returns {string}
 */
function withoutSearch(href) {
  const url = new URL(href);
  return url.origin + url.pathname;
}

/**
 * Red primero; sin red, la copia guardada. Se usa para las páginas y para el
 * catálogo, que cambia cada vez que se guarda desde el panel.
 * @param {Request} request
 * @returns {Promise<Response | undefined>}  undefined si no hay red ni copia.
 */
async function networkFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  const key = withoutSearch(request.url);
  try {
    const response = await fetch(request, { cache: "no-cache" });
    if (response.ok) {
      await cache.put(key, response.clone());
    }
    return response;
  } catch {
    return cache.match(key);
  }
}

/**
 * Ruta interna de la tienda equivalente a una página del servidor:
 * /p/<producto> → #/producto/<producto>; /c/<categoría> → #/?cat=<categoría>.
 * Es la misma regla de js/path-boot.js y js/core/router.js (una prueba lo comprueba).
 * @param {URL} url
 * @returns {string | null}  Dirección completa con la ruta interna, o null si no es una de esas páginas.
 */
function storeRouteFor(url) {
  const scope = new URL(sw.registration.scope);
  if (!url.pathname.startsWith(scope.pathname)) {
    return null;
  }
  const match = /^\/([pc])\/([^/]+)\/?$/.exec(`/${url.pathname.slice(scope.pathname.length)}`);
  if (match === null) {
    return null;
  }
  const hash = match[1] === "p" ? `#/producto/${match[2]}` : `#/?cat=${match[2]}`;
  return `${scope.href}${hash}`;
}

/**
 * Aviso de «sin conexión» para una página que no está guardada.
 * @returns {Response}
 */
function offlinePage() {
  const home = new URL(sw.registration.scope).pathname;
  // Las hojas de estilo se piden a la caché de la tienda: si ya se visitó, el aviso sale con su aspecto.
  const styles = ["layers", "reset", "fonts", "tokens", "base", "layout", "components/buttons"]
    .map((name) => `<link rel="stylesheet" href="${home}css/${name}.css">`)
    .join("");
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8">`
    + `<meta name="viewport" content="width=device-width, initial-scale=1"><title>Sin conexión · Núa</title>${styles}</head>`
    + `<body><main class="container"><h1>Sin conexión</h1>`
    + `<p>Esta página necesita internet. Revisa tu conexión y vuelve a intentarlo.</p>`
    + `<p><a class="button" href="${home}">Ver el catálogo guardado</a></p></main></body></html>`;
  return new Response(html, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

/**
 * Una página de la tienda: red primero y, sin red, lo mejor que haya guardado.
 * @param {Request} request
 * @param {URL} url
 * @returns {Promise<Response>}
 */
async function navigate(request, url) {
  const response = await networkFirst(request);
  if (response !== undefined) {
    return response;
  }
  // Sin red y sin copia de esa página.
  const storeRoute = storeRouteFor(url);
  if (storeRoute !== null) {
    // Un producto o una categoría: la portada guardada sabe mostrarlos por su ruta interna.
    return Response.redirect(storeRoute, 302);
  }
  const scope = new URL(sw.registration.scope);
  const isHome = url.pathname === scope.pathname || url.pathname === `${scope.pathname}index.html`;
  const home = isHome ? await (await caches.open(SHELL_CACHE)).match("./") : undefined;
  return home ?? offlinePage();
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

/** Pestañas del panel abiertas, por su identificador de cliente. */
/** @type {Set<string>} */
const adminClients = new Set();

/** Identificadores que se recuerdan como mucho (cada vez que se abre el panel hay uno nuevo). */
const ADMIN_CLIENTS_KEPT = 50;

/**
 * Apunta una pestaña como del panel.
 * @param {string} clientId
 * @returns {void}
 */
function rememberAdminClient(clientId) {
  if (clientId === "") {
    return;
  }
  if (adminClients.size >= ADMIN_CLIENTS_KEPT) {
    adminClients.clear();
  }
  adminClients.add(clientId);
}

/**
 * ¿Lo pide una pestaña del panel? Entonces va a la red tal cual, sea lo que sea.
 *
 * No basta con mirar la dirección de lo pedido: el panel usa módulos y estilos
 * que también usa la tienda (js/lib/…, js/domain/…, css/tokens.css), y esos
 * están guardados. La pestaña se apunta cuando abre el panel; si este service
 * worker se reinició desde entonces y ya no la recuerda, se la reconoce por
 * quién hace la petición (la página del panel o uno de sus módulos).
 * @param {FetchEvent} event
 * @param {URL} url  Dirección de lo que se pide.
 * @returns {boolean}
 */
function askedByAdmin(event, url) {
  const { request } = event;
  if (request.mode === "navigate") {
    if (!isAdmin(url)) {
      return false;
    }
    rememberAdminClient(event.resultingClientId);
    return true;
  }
  if (adminClients.has(event.clientId)) {
    return true;
  }
  if (request.referrer !== "" && isAdmin(new URL(request.referrer))) {
    rememberAdminClient(event.clientId);
    return true;
  }
  return false;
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
 * ¿La respuesta trae de verdad la imagen o la fuente que se pidió?
 *
 * Cloudflare Pages contesta a la dirección de un archivo que no existe con la
 * portada y un «200». Pasa al pedir la versión para ampliar de una foto que no
 * la tiene (js/ui/components/photo-zoom.js). Guardada como si fuera la foto,
 * esa página ocuparía en la caché el sitio de una foto de verdad.
 * @param {Response} response
 * @returns {boolean}
 */
function carriesMedia(response) {
  const contentType = (response.headers.get("Content-Type") ?? "").toLowerCase();
  const isPage = contentType.startsWith("text/html");
  return response.ok && !isPage;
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
    if (carriesMedia(response)) {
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

  // Panel (y todo lo que pide una pestaña del panel) y API: siempre a la red, sin caché.
  // askedByAdmin se consulta siempre, aunque la dirección ya sea del panel: es quien apunta la pestaña.
  const fromPanel = askedByAdmin(event, url);
  if (fromPanel || isAdmin(url) || url.pathname.includes("/api/")) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(navigate(request, url));
    return;
  }

  // Catálogo y datos de la tienda (WhatsApp, Yape): siempre la versión más nueva si hay red.
  if (url.pathname.endsWith("/data/catalogo.json") || url.pathname.endsWith("/data/tienda.json")) {
    event.respondWith(networkFirst(request).then((response) => response ?? Response.error()));
    return;
  }

  if (isMedia(request)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(request, event));
});
