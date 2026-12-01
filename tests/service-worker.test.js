// @ts-check

/**
 * @file Pruebas del funcionamiento sin conexión y de la actualización de la tienda.
 *
 * El service worker (sw.js) y los guiones de arranque (js/path-boot.js y
 * js/update-boot.js) son scripts clásicos: no pueden importar módulos, así que
 * repiten a mano dos datos que el resto del código también usa (la regla de las
 * direcciones /p/… y /c/…, y el texto del aviso de actualización). Estas
 * pruebas leen los archivos y comprueban que esas copias siguen siendo iguales
 * y que todo lo que el service worker da por hecho existe de verdad.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import vm from "node:vm";

import { pathToHash } from "../js/core/router.js";
import { registerServiceWorker } from "../js/core/service-worker.js";

/**
 * Lee un archivo del proyecto como texto.
 * @param {string} relativePath  Ruta desde la raíz del proyecto.
 * @returns {string}
 */
function readProjectFile(relativePath) {
  return readFileSync(new URL(`../${relativePath}`, import.meta.url), "utf8");
}

/**
 * ¿Existe ese archivo en el proyecto?
 * @param {string} relativePath
 * @returns {boolean}
 */
function projectFileExists(relativePath) {
  return existsSync(new URL(`../${relativePath}`, import.meta.url));
}

/**
 * Los textos entre comillas de una lista escrita en el código: `["a", "b"]` → ["a", "b"].
 * @param {string} source      Código donde está la lista.
 * @param {RegExp} listPattern Expresión cuyo primer grupo captura el contenido de la lista.
 * @returns {string[]}
 */
function quotedItems(source, listPattern) {
  const match = listPattern.exec(source);
  assert.ok(match !== null, `no se encontró la lista ${listPattern}`);
  return [...match[1].matchAll(/"([^"]*)"/g)].map((item) => item[1]);
}

const SERVICE_WORKER = readProjectFile("sw.js");
const UPDATE_BOOT = readProjectFile("js/update-boot.js");
const PATH_BOOT = readProjectFile("js/path-boot.js");
const ROUTER = readProjectFile("js/core/router.js");
const STORE_PAGE = readProjectFile("index.html");

/** La regla de las direcciones públicas, tal como está escrita en el código. */
const PUBLIC_PATH_RULE = "/^\\/([pc])\\/([^/]+)\\/?$/";

test("la regla de /p/… y /c/… es la misma en el enrutador, el arranque y el service worker", () => {
  assert.ok(ROUTER.includes(PUBLIC_PATH_RULE), "js/core/router.js");
  assert.ok(PATH_BOOT.includes(PUBLIC_PATH_RULE), "js/path-boot.js");
  assert.ok(SERVICE_WORKER.includes(PUBLIC_PATH_RULE), "sw.js");

  // Y las tres construyen la misma ruta interna a partir de ella.
  assert.equal(pathToHash("/p/jabon-cafe"), "#/producto/jabon-cafe");
  assert.equal(pathToHash("/c/jabones"), "#/?cat=jabones");
  for (const source of [PATH_BOOT, SERVICE_WORKER]) {
    assert.ok(source.includes("`#/producto/${"));
    assert.ok(source.includes("`#/?cat=${"));
  }
});

test("el aviso de actualización que envía sw.js es el que espera js/update-boot.js", () => {
  const declaration = /const UPDATED_MESSAGE = "([^"]+)";/;
  const sent = declaration.exec(SERVICE_WORKER);
  const expected = declaration.exec(UPDATE_BOOT);

  assert.ok(sent !== null, "sw.js declara UPDATED_MESSAGE");
  assert.ok(expected !== null, "js/update-boot.js declara UPDATED_MESSAGE");
  assert.equal(sent[1], expected[1]);
});

test("la tienda carga js/update-boot.js como script clásico antes de sus módulos", () => {
  const classicScript = STORE_PAGE.indexOf('<script src="js/update-boot.js"></script>');
  const firstModule = STORE_PAGE.indexOf('<script type="module"');
  const endOfHead = STORE_PAGE.indexOf("</head>");

  assert.ok(classicScript !== -1, "index.html carga js/update-boot.js");
  assert.ok(classicScript < firstModule, "se carga antes que los módulos");
  assert.ok(classicScript < endOfHead, "se carga dentro de <head>");
});

test("solo la ficha de producto se marca como «se vuelve a abrir sola»", () => {
  // js/update-boot.js recarga con esa ficha abierta (si la persona aún no tocó nada), porque la
  // dirección la reabre. Cualquier otro diálogo (la lista, un pago) se perdería: no debe llevar la marca.
  const marker = /REOPENS_FROM_URL = "([^"]+)"/.exec(UPDATE_BOOT);
  assert.ok(marker !== null, "js/update-boot.js declara la marca");

  const dialogs = STORE_PAGE.match(/<dialog\b[^>]*>/g) ?? [];
  const marked = dialogs.filter((tag) => tag.includes(marker[1]));
  assert.equal(marked.length, 1, "un solo diálogo marcado");
  assert.ok(marked[0].includes("data-product-dialog"), "y es la ficha de producto");
});

test("lo que el service worker guarda al instalarse existe (si falta un archivo, la instalación entera falla)", () => {
  const shellFiles = quotedItems(SERVICE_WORKER, /const SHELL_FILES = \[([^\]]*)\];/);

  assert.ok(shellFiles.includes("./"), "la portada se guarda como «./»");
  // Cloudflare Pages redirige index.html a «/», y una redirección hace fallar cache.addAll().
  assert.equal(shellFiles.includes("index.html"), false);

  for (const file of shellFiles) {
    if (file === "./") {
      continue;
    }
    assert.ok(projectFileExists(file), `falta ${file}`);
  }
});

test("la página de «sin conexión» solo pide hojas de estilo que existen", () => {
  const styleNames = quotedItems(SERVICE_WORKER, /const styles = \[([^\]]*)\]/);

  assert.ok(styleNames.length > 0);
  for (const name of styleNames) {
    assert.ok(projectFileExists(`css/${name}.css`), `falta css/${name}.css`);
  }
});

/**
 * Pone sw.js en marcha dentro de un entorno de mentira y devuelve una función
 * que le presenta una petición y dice si el service worker decide responderla
 * él (true) o dejarla pasar a la red tal cual (false).
 * @returns {(request: FakeRequest) => boolean}
 */
function startServiceWorker() {
  /** @type {Record<string, (event: any) => void>} */
  const listeners = {};
  /** Una caché vacía: lo que el service worker decida responder acabará pidiéndolo a la red. */
  const emptyCache = { match: async () => undefined, put: async () => undefined, keys: async () => [], delete: async () => false, addAll: async () => undefined };
  const scope = {
    addEventListener: (/** @type {string} */ type, /** @type {(event: any) => void} */ listener) => { listeners[type] = listener; },
    location: { origin: "https://nua.pages.dev" },
    clients: { claim: async () => undefined, matchAll: async () => [] },
    skipWaiting: async () => undefined,
  };
  const context = vm.createContext({
    self: scope,
    caches: { open: async () => emptyCache, keys: async () => [], delete: async () => false, match: async () => undefined },
    fetch: async () => new Response("red"),
    URL,
    Response,
    Request,
    Promise,
    console,
  });
  vm.runInContext(SERVICE_WORKER, context);

  return (request) => {
    let answered = false;
    listeners.fetch({
      request: { method: "GET", mode: "cors", destination: "script", referrer: "", headers: new Headers(), ...request, url: `https://nua.pages.dev${request.path}` },
      clientId: request.clientId ?? "",
      resultingClientId: request.resultingClientId ?? "",
      respondWith: (/** @type {Promise<unknown>} */ response) => {
        answered = true;
        // Lo que responda da igual aquí; solo importa si decidió responder.
        Promise.resolve(response).catch(() => undefined);
      },
      waitUntil: (/** @type {Promise<unknown>} */ work) => {
        Promise.resolve(work).catch(() => undefined);
      },
    });
    return answered;
  };
}

/**
 * Una petición de prueba.
 * @typedef {Object} FakeRequest
 * @property {string} path                 "/js/lib/dom.js"
 * @property {string} [mode]               "navigate" al abrir una página.
 * @property {string} [method]
 * @property {string} [destination]
 * @property {string} [referrer]           Dirección de quien la pide.
 * @property {string} [clientId]           Pestaña que la pide.
 * @property {string} [resultingClientId]  Pestaña que se abre (solo al navegar).
 */

test("el panel de administración y la API nunca se sirven desde la caché", () => {
  // El panel edita el catálogo: una copia vieja haría perder cambios. La API cobra y registra pedidos.
  const answers = startServiceWorker();
  assert.equal(answers({ path: "/admin", mode: "navigate", destination: "document", resultingClientId: "panel" }), false, "Cloudflare Pages sirve el panel en /admin");
  assert.equal(answers({ path: "/admin.html", mode: "navigate", destination: "document", resultingClientId: "panel-2" }), false);
  assert.equal(answers({ path: "/js/admin/main.js", clientId: "x" }), false);
  assert.equal(answers({ path: "/css/admin.css", destination: "style", clientId: "x" }), false);
  assert.equal(answers({ path: "/api/pedidos", destination: "", clientId: "x" }), false);
  assert.equal(answers({ path: "/api/eventos", destination: "", clientId: "tienda" }), false);
  // Lo que no es GET tampoco lo toca (los avisos de las estadísticas, los pedidos).
  assert.equal(answers({ path: "/js/lib/dom.js", method: "POST", clientId: "tienda" }), false);
});

test("lo que pide una pestaña del panel va a la red aunque también lo use la tienda", () => {
  // Con un solo módulo compartido en versión vieja, el panel recién actualizado no arranca
  // («no provide an export named…») o guarda los datos con reglas antiguas.
  const answers = startServiceWorker();

  // La tienda: sus páginas, módulos, estilos y fotos sí los atiende el service worker.
  assert.equal(answers({ path: "/", mode: "navigate", destination: "document", resultingClientId: "tienda" }), true);
  assert.equal(answers({ path: "/js/lib/dom.js", clientId: "tienda", referrer: "https://nua.pages.dev/js/store-app.js" }), true);
  assert.equal(answers({ path: "/css/tokens.css", destination: "style", clientId: "tienda", referrer: "https://nua.pages.dev/" }), true);
  assert.equal(answers({ path: "/data/catalogo.json", destination: "", clientId: "tienda", referrer: "https://nua.pages.dev/" }), true);

  // El panel se abre: su pestaña queda apuntada y todo lo suyo pasa de largo, lo pida quien lo pida.
  assert.equal(answers({ path: "/admin", mode: "navigate", destination: "document", resultingClientId: "panel" }), false);
  assert.equal(answers({ path: "/js/lib/dom.js", clientId: "panel", referrer: "https://nua.pages.dev/js/ui/toast.js" }), false, "un módulo compartido que importa otro módulo compartido");
  assert.equal(answers({ path: "/css/tokens.css", destination: "style", clientId: "panel", referrer: "https://nua.pages.dev/admin" }), false);
  assert.equal(answers({ path: "/data/catalogo.json", destination: "", clientId: "panel", referrer: "https://nua.pages.dev/js/admin/catalog-source.js" }), false);
  assert.equal(answers({ path: "/assets/fonts/bricolage.woff2", destination: "font", clientId: "panel", referrer: "https://nua.pages.dev/css/fonts.css" }), false);
  // …y la tienda, abierta en otra pestaña, sigue igual.
  assert.equal(answers({ path: "/js/lib/dom.js", clientId: "tienda", referrer: "https://nua.pages.dev/js/store-app.js" }), true);

  // El service worker se reinició y ya no recuerda la pestaña: la reconoce por quién pide.
  const restarted = startServiceWorker();
  assert.equal(restarted({ path: "/js/lib/format.js", clientId: "panel-viejo", referrer: "https://nua.pages.dev/js/admin/stats/stats-view.js" }), false, "lo importa un módulo del panel");
  assert.equal(restarted({ path: "/css/components/stats.css", destination: "style", clientId: "panel-b", referrer: "https://nua.pages.dev/admin" }), false, "lo pide la página del panel");
  assert.equal(restarted({ path: "/js/lib/dom.js", clientId: "panel-viejo", referrer: "https://nua.pages.dev/js/lib/format.js" }), false, "y desde entonces, todo lo de esa pestaña");
  assert.equal(restarted({ path: "/js/lib/dom.js", clientId: "otra", referrer: "https://nua.pages.dev/js/lib/format.js" }), true);
});

test("el panel carga su propio aviso de actualización, desde la carpeta que nunca se guarda", () => {
  const panel = readProjectFile("admin.html");
  const boot = readProjectFile("js/admin/update-boot.js");
  const declaration = /const UPDATED_MESSAGE = "([^"]+)";/;
  assert.equal(declaration.exec(boot)?.[1], declaration.exec(SERVICE_WORKER)?.[1], "el mismo aviso que envía sw.js");

  const classicScript = panel.indexOf('<script src="js/admin/update-boot.js"></script>');
  assert.ok(classicScript !== -1, "admin.html carga js/admin/update-boot.js");
  assert.ok(classicScript < panel.indexOf('<script type="module"'), "antes que los módulos: debe escuchar aunque estos no arranquen");
  assert.ok(classicScript < panel.indexOf('<link rel="modulepreload"'), "y antes de pedirlos por adelantado");
  // El service worker de cualquier versión deja pasar js/admin/: el guion llega siempre nuevo.
  assert.ok(SERVICE_WORKER.includes('url.pathname.includes("/js/admin/")'));
  // No recarga con trabajo a medias.
  assert.match(boot, /dataset\.state === "clean"/);
  assert.match(boot, /dataset\.ready === "true"/);
});

test("el service worker se registra aunque la tienda arranque cuando la página ya terminó de cargar", () => {
  /** Guiones registrados. */
  /** @type {string[]} */
  const registered = [];
  /** Escuchas de «load» pendientes. */
  /** @type {Array<() => void>} */
  let onLoad = [];
  const original = {
    navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator"),
    location: Object.getOwnPropertyDescriptor(globalThis, "location"),
    document: Object.getOwnPropertyDescriptor(globalThis, "document"),
    window: Object.getOwnPropertyDescriptor(globalThis, "window"),
  };

  /**
   * Monta un navegador de mentira en un momento concreto de la carga.
   * @param {"loading" | "interactive" | "complete"} readyState
   * @param {string} [hostname]
   * @returns {void}
   */
  function browserAt(readyState, hostname = "nua-oficial.pages.dev") {
    registered.length = 0;
    onLoad = [];
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { serviceWorker: { register: (/** @type {string} */ script) => { registered.push(script); return Promise.resolve(); } } },
    });
    Object.defineProperty(globalThis, "location", { configurable: true, value: { protocol: hostname === "localhost" ? "http:" : "https:", hostname } });
    Object.defineProperty(globalThis, "document", { configurable: true, value: { readyState } });
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { addEventListener: (/** @type {string} */ type, /** @type {() => void} */ listener) => { if (type === "load") { onLoad.push(listener); } } },
    });
  }

  try {
    // La tienda arranca antes de que la página termine de cargar: espera al aviso de «load».
    browserAt("interactive");
    registerServiceWorker();
    assert.deepEqual(registered, [], "aún no: compite con las descargas de la primera visita");
    assert.equal(onLoad.length, 1);
    onLoad[0]();
    assert.deepEqual(registered, ["sw.js"]);

    // La tienda arranca con la página ya cargada (lo habitual desde el arranque en dos tiempos):
    // ese aviso ya pasó y no se repite, así que se registra en el momento.
    browserAt("complete");
    registerServiceWorker();
    assert.deepEqual(registered, ["sw.js"]);
    assert.equal(onLoad.length, 0);

    // En local también; en una página abierta como archivo o por http sin cifrar, no.
    browserAt("complete", "localhost");
    registerServiceWorker();
    assert.deepEqual(registered, ["sw.js"]);
    browserAt("complete", "tienda.example");
    Object.defineProperty(globalThis, "location", { configurable: true, value: { protocol: "http:", hostname: "tienda.example" } });
    registerServiceWorker();
    assert.deepEqual(registered, []);
  } finally {
    for (const [name, descriptor] of Object.entries(original)) {
      if (descriptor === undefined) {
        delete (/** @type {Record<string, unknown>} */ (/** @type {unknown} */ (globalThis)))[name];
      } else {
        Object.defineProperty(globalThis, name, descriptor);
      }
    }
  }
});
