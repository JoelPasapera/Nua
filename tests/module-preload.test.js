// @ts-check

/**
 * @file Pruebas de la carga rápida: la lista de módulos que cada página pide
 * de una vez (tools/module-preload/), el arranque en dos tiempos de la tienda
 * (js/main.js) y lo demás que se adelanta al abrir (catálogo, datos de la
 * tienda, foto del producto, fotos de la primera pantalla).
 *
 * La prueba que más importa es la que compara cada lista escrita con la que
 * sale del código: si alguien añade o quita un módulo y olvida ejecutar
 * «npm run precarga», falla aquí y no en la tienda.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";

import { entryOfListModule, modulesListedIn, writeModuleList } from "../tools/module-preload/list-module.js";
import { importsOf, modulesNeededBy, resolveImport, tokenize } from "../tools/module-preload/module-graph.js";
import { entryModuleOf, hasPreloadBlock, preloadedModulesIn, writePreloads } from "../tools/module-preload/preload-markup.js";
import { CATALOG_URL, SETTINGS_URL, requestStoreData, takeEarlyResponse } from "../js/boot/early-data.js";
import { afterFirstPaint } from "../js/boot/staged-start.js";
import { STORE_ENTRY, STORE_MODULES } from "../js/boot/store-modules.js";
import { loadCatalog } from "../js/data/catalog-loader.js";
import { loadStoreSettings } from "../js/data/store-settings.js";
import { isUnfiltered, DEFAULT_QUERY } from "../js/domain/catalog-query.js";
import { galleryPhotos, openingPhoto, variantPhotos } from "../js/domain/product-photos.js";
import { cardPhotoLoading, showcasePhotoLoading } from "../js/domain/storefront.js";
import { readCatalog } from "../server/catalog-view.js";
import { buildCategoryPage, buildHomePage, buildProductPage } from "../server/store-page.js";
import { makeProduct } from "./fixtures.js";

const ROOT = new URL("../", import.meta.url);

/**
 * Lee un archivo del proyecto como texto.
 * @param {string} relativePath  Ruta desde la raíz del proyecto.
 * @returns {string}
 */
function read(relativePath) {
  return readFileSync(new URL(relativePath, ROOT), "utf8");
}

/** Páginas del proyecto que llevan lista de módulos. */
const PAGES_WITH_LIST = readdirSync(ROOT)
  .filter((name) => name.endsWith(".html"))
  .filter((name) => hasPreloadBlock(read(name)));

test("el lector de imports reconoce todas las formas de importar", () => {
  const source = [
    'import a from "./a.js";',
    'import { b, c as d } from "./b.js";',
    'import * as e from "./e.js";',
    "import f, { g } from './f.js';",
    "import {",
    "  h,",
    "  i,",
    '} from "./h.js";',
    'import "./efecto.js";',
    'export { j } from "./j.js";',
    'export * from "./k.js";',
    'export * as l from "./l.js";',
    'import from from "./from.js";',
  ].join("\n");
  assert.deepEqual(importsOf(source).fixed, [
    "./a.js", "./b.js", "./e.js", "./f.js", "./h.js", "./efecto.js", "./j.js", "./k.js", "./l.js", "./from.js",
  ]);
});

test("el lector de imports no se deja engañar por comentarios, textos, plantillas ni expresiones regulares", () => {
  const source = [
    '/** @typedef {import("./tipo.js").Tipo} Tipo */',
    '// import { no } from "./comentario.js";',
    "/* import { tampoco } from './bloque.js'; */",
    'import { si } from "./real.js";',
    'const texto = "import { x } from \\"./texto.js\\"";',
    "const plantilla = `import { y } from \"./plantilla.js\" ${nombre} \\` sigue`;",
    'const patron = /import .* from "[^"]*"/g;',
    "const mitad = total / 2; const otra = mitad / 4;",
    'const objeto = { import: 1, export: 2 }; objeto.import = 3;',
    'export const propio = 1;',
    'export function declarada() {}',
    'export default class {}',
    'const aqui = import.meta.url;',
    'const tarde = () => import("./a-demanda.js");',
    "const anidada = `${`${valor}`} ${import('./en-plantilla.js')}`;",
    'export { si as tambien } from "./segundo.js";',
  ].join("\n");
  const imports = importsOf(source);
  assert.deepEqual(imports.fixed, ["./real.js", "./segundo.js"]);
  assert.deepEqual(imports.lazy, ["./a-demanda.js", "./en-plantilla.js"]);

  // Una barra de división tras un paréntesis o un nombre no abre una expresión regular que se trague el resto.
  const division = tokenize('const a = (b) / c; import { d } from "./d.js"; const e = f / g / h;');
  assert.equal(division.filter((token) => token.kind === "regex").length, 0);
  assert.deepEqual(importsOf('const a = (b) / c; import { d } from "./d.js";').fixed, ["./d.js"]);
  // Y una expresión regular con comillas y barras dentro de corchetes no abre un texto.
  assert.deepEqual(importsOf('const r = /["\'/]+/; import { z } from "./z.js";').fixed, ["./z.js"]);
});

test("las rutas de los imports se resuelven desde la carpeta de quien importa", () => {
  assert.equal(resolveImport("js/main.js", "./core/store.js"), "js/core/store.js");
  assert.equal(resolveImport("js/ui/components/gallery.js", "../../lib/dom.js"), "js/lib/dom.js");
  assert.equal(resolveImport("js/ui/a.js", "./b/../c.js"), "js/ui/c.js");
  assert.throws(() => resolveImport("js/main.js", "lodash"), /no es una ruta relativa/);
  assert.throws(() => resolveImport("main.js", "../fuera.js"), /se sale del proyecto/);
});

test("la lista de una página reúne todo lo que importa su módulo de entrada, una vez y en orden estable", () => {
  /** @type {Record<string, string>} */
  const files = {
    "js/main.js": 'import "./a.js"; import "./b.js";',
    "js/a.js": 'import "./lib/c.js"; import "./b.js";',
    "js/b.js": 'import "./lib/c.js"; const tarde = () => import("./tarde.js");',
    "js/lib/c.js": 'import "../a.js"; export const c = 1;',
    "js/tarde.js": "export const tarde = 1;",
  };
  const list = modulesNeededBy("js/main.js", (path) => files[path]);
  // Sin el módulo de entrada, sin repetidos (aunque haya un ciclo) y sin lo que se importa a demanda.
  assert.deepEqual(list, ["js/a.js", "js/b.js", "js/lib/c.js"]);
});

test("la lista se escribe entre sus marcas y se vuelve a leer igual", () => {
  const html = [
    "<head>",
    "  <!-- precarga:inicio -->",
    "  <!-- precarga:fin -->",
    '  <script type="module" src="js/main.js"></script>',
    "</head>",
  ].join("\n");
  assert.equal(entryModuleOf(html), "js/main.js");
  assert.equal(entryModuleOf("<p>sin módulos</p>"), null);

  const written = writePreloads(html, ["js/a.js", "js/b.js"]);
  assert.deepEqual(preloadedModulesIn(written), ["js/a.js", "js/b.js"]);
  assert.match(written, /\n {2}<link rel="modulepreload" href="js\/a\.js">\n {2}<link rel="modulepreload" href="js\/b\.js">\n {2}<!-- precarga:fin -->/);
  // Escribirla dos veces no la duplica, y una lista más corta retira lo que sobra.
  assert.equal(writePreloads(written, ["js/a.js", "js/b.js"]), written);
  assert.deepEqual(preloadedModulesIn(writePreloads(written, ["js/b.js"])), ["js/b.js"]);
  // Una página sin marcas se deja como está.
  assert.equal(writePreloads("<head></head>", ["js/a.js"]), "<head></head>");
});

test("la lista de módulos de cada página está al día (si falla: «npm run precarga»)", () => {
  assert.deepEqual(PAGES_WITH_LIST, ["admin.html", "index.html", "libro-de-reclamaciones.html", "privacidad.html"]);
  for (const page of PAGES_WITH_LIST) {
    const html = read(page);
    const entry = entryModuleOf(html);
    assert.ok(entry !== null, `${page} carga un módulo de entrada`);
    const expected = modulesNeededBy(entry, read);
    assert.deepEqual(preloadedModulesIn(html), expected, `${page}: la lista no coincide con el código. Ejecuta «npm run precarga».`);
    for (const path of expected) {
      assert.ok(existsSync(new URL(path, ROOT)), `${page} pide ${path}, que no existe`);
    }
    // La lista va antes del módulo de entrada: el navegador la ve a la vez que él.
    assert.ok(html.indexOf("precarga:fin") < html.indexOf(`src="${entry}"`), page);
  }
});

test("la lista también se escribe dentro de un módulo y se vuelve a leer igual", () => {
  const source = [
    'export const DEMO_ENTRY = "js/app.js";',
    "// precarga:inicio",
    "export const DEMO_MODULES = Object.freeze([",
    "]);",
    "// precarga:fin",
    "export const otra = 1;",
  ].join("\n");
  assert.equal(entryOfListModule(source), "js/app.js");
  assert.equal(entryOfListModule("export const nada = 1;"), null);
  assert.deepEqual(modulesListedIn(source), []);

  const written = writeModuleList(source, ["js/app.js", "js/lib/a.js"]);
  assert.deepEqual(modulesListedIn(written), ["js/app.js", "js/lib/a.js"]);
  assert.match(written, /\/\/ precarga:inicio\nexport const DEMO_MODULES = Object\.freeze\(\[\n {2}"js\/app\.js",\n {2}"js\/lib\/a\.js",\n\]\);\n\/\/ precarga:fin\nexport const otra = 1;/);
  // Escribirla dos veces no cambia nada, y un archivo sin marcas se deja como está.
  assert.equal(writeModuleList(written, ["js/app.js", "js/lib/a.js"]), written);
  assert.equal(writeModuleList("export const nada = 1;", ["js/a.js"]), "export const nada = 1;");
});

test("la lista de módulos de la tienda está al día y es la que se pide tras el primer pintado", () => {
  const source = read("js/boot/store-modules.js");
  const entry = entryOfListModule(source);
  assert.equal(entry, STORE_ENTRY);
  const expected = [STORE_ENTRY, ...modulesNeededBy(STORE_ENTRY, read)];
  assert.deepEqual(modulesListedIn(source), expected, "js/boot/store-modules.js no coincide con el código. Ejecuta «npm run precarga».");
  assert.deepEqual([...STORE_MODULES], expected);
  for (const path of expected) {
    assert.ok(existsSync(new URL(path, ROOT)), `la tienda pide ${path}, que no existe`);
  }

  // js/main.js pide la lista entera y arranca justo el módulo del que parte.
  const main = read("js/main.js");
  const imports = importsOf(main);
  // Además del arranque, solo sabe pedir (si ese arranque falla) el módulo que da parte del fallo.
  assert.deepEqual(imports.lazy.map((specifier) => resolveImport("js/main.js", specifier)), [STORE_ENTRY, "js/boot/start-failure.js"]);
  assert.ok(existsSync(new URL("js/boot/start-failure.js", ROOT)));
  assert.ok(main.includes("preloadModules(STORE_MODULES);"));
  // Antes del primer pintado solo se descargan el módulo de entrada y sus tres ayudantes: nada de la tienda.
  assert.deepEqual(modulesNeededBy("js/main.js", read), ["js/boot/early-data.js", "js/boot/staged-start.js", "js/boot/store-modules.js"]);
  assert.equal(expected.includes("js/main.js"), false);
});

test("la tienda arranca después del primer pintado, una sola vez, y no se queda esperando", () => {
  /** Fotogramas pedidos con requestAnimationFrame. */
  /** @type {Array<() => void>} */
  let frames = [];
  /** Tareas encoladas con setTimeout, con su espera. */
  /** @type {Array<{ run: () => void, delay: number }>} */
  let timers = [];
  /** @type {Record<string, () => void>} */
  let listeners = {};
  const original = {
    document: globalThis.document,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    setTimeout: globalThis.setTimeout,
  };

  /**
   * Prepara un navegador de mentira, con el reloj parado.
   * @param {"visible" | "hidden"} visibility
   */
  const fakeBrowser = (visibility) => {
    frames = [];
    timers = [];
    listeners = {};
    Object.assign(globalThis, {
      document: {
        visibilityState: visibility,
        addEventListener: (/** @type {string} */ type, /** @type {() => void} */ listener) => {
          listeners[type] = listener;
        },
      },
      requestAnimationFrame: (/** @type {() => void} */ callback) => {
        frames.push(callback);
        return frames.length;
      },
      setTimeout: (/** @type {() => void} */ run, /** @type {number} */ delay) => {
        timers.push({ run, delay });
        return timers.length;
      },
    });
  };
  /** Ejecuta las tareas encoladas sin espera (las que van justo después del fotograma). */
  const runImmediateTasks = () => {
    for (const timer of timers.filter((entry) => entry.delay === 0)) {
      timer.run();
    }
  };

  try {
    // Pestaña a la vista: espera al fotograma y arranca en la tarea siguiente, no dentro de él.
    fakeBrowser("visible");
    let starts = 0;
    afterFirstPaint(() => {
      starts += 1;
    });
    assert.equal(starts, 0, "no arranca antes de pintar");
    assert.equal(frames.length, 1);
    frames[0]();
    assert.equal(starts, 0, "dentro del fotograma aún no se ha pintado");
    runImmediateTasks();
    assert.equal(starts, 1);
    // Los demás avisos (cambio de visibilidad, red de seguridad) ya no vuelven a arrancarla.
    listeners.visibilitychange();
    for (const timer of timers) {
      timer.run();
    }
    assert.equal(starts, 1);

    // Pestaña abierta en segundo plano: no se pinta nada, arranca de inmediato.
    fakeBrowser("hidden");
    let hiddenStarts = 0;
    afterFirstPaint(() => {
      hiddenStarts += 1;
    });
    assert.equal(hiddenStarts, 1);
    assert.equal(frames.length, 0);

    // Si la pestaña pasa a segundo plano antes del primer fotograma, tampoco se queda esperando.
    fakeBrowser("visible");
    let lateStarts = 0;
    afterFirstPaint(() => {
      lateStarts += 1;
    });
    listeners.visibilitychange();
    assert.equal(lateStarts, 1);

    // Y si el aviso del fotograma no llega nunca, la red de seguridad la arranca.
    fakeBrowser("visible");
    let safetyStarts = 0;
    afterFirstPaint(() => {
      safetyStarts += 1;
    });
    const safetyNet = timers.find((entry) => entry.delay > 0);
    assert.ok(safetyNet !== undefined && safetyNet.delay <= 5000, "hay una red de seguridad de pocos segundos");
    safetyNet.run();
    assert.equal(safetyStarts, 1);
  } finally {
    Object.assign(globalThis, original);
  }
});

test("el catálogo y los datos de la tienda se piden una sola vez, antes de que arranque la tienda", async () => {
  // js/main.js los pide nada más empezar, antes de esperar al primer pintado.
  const main = read("js/main.js");
  assert.ok(main.indexOf("requestStoreData();") !== -1 && main.indexOf("requestStoreData();") < main.indexOf("afterFirstPaint("));
  // …y la tienda recoge esas mismas respuestas en vez de pedirlas otra vez.
  const app = read("js/store-app.js");
  assert.match(app, /loadCatalog\(CATALOG_URL, takeEarlyResponse\(CATALOG_URL\)\)/);
  assert.match(app, /loadStoreSettings\(SETTINGS_URL, takeEarlyResponse\(SETTINGS_URL\)\)/);
  // Sin <link rel="preload" as="fetch">: con la página atendida por el service worker, el navegador
  // no la aprovechaba y cada archivo se pedía dos veces.
  assert.doesNotMatch(read("index.html"), /as="fetch"/);

  /** Direcciones pedidas a la red. */
  /** @type {string[]} */
  const fetched = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = /** @type {typeof fetch} */ (async (url) => {
    fetched.push(String(url));
    const body = String(url) === CATALOG_URL ? { categories: [{ id: "a", name: "A" }], products: [] } : {};
    return new Response(JSON.stringify(body));
  });
  try {
    requestStoreData();
    assert.deepEqual(fetched, [CATALOG_URL, SETTINGS_URL]);

    const catalog = await loadCatalog(CATALOG_URL, takeEarlyResponse(CATALOG_URL));
    const settings = await loadStoreSettings(SETTINGS_URL, takeEarlyResponse(SETTINGS_URL));
    assert.equal(catalog.categories.length, 1);
    assert.equal(typeof settings.whatsapp, "string");
    assert.deepEqual(fetched, [CATALOG_URL, SETTINGS_URL], "la tienda usa lo ya pedido: ninguna petición más");

    // Cada respuesta se entrega una vez: un reintento vuelve a pedirla a la red.
    assert.equal(takeEarlyResponse(CATALOG_URL), undefined);
    await loadCatalog(CATALOG_URL, takeEarlyResponse(CATALOG_URL));
    assert.deepEqual(fetched, [CATALOG_URL, SETTINGS_URL, CATALOG_URL]);

    // Si la petición adelantada falla (sin red), no queda como un error sin atender: lo recibe quien la recoge.
    globalThis.fetch = /** @type {typeof fetch} */ (async () => {
      throw new TypeError("Failed to fetch");
    });
    requestStoreData();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await assert.rejects(loadCatalog(CATALOG_URL, takeEarlyResponse(CATALOG_URL)), /Failed to fetch/);
    const fallback = await loadStoreSettings(SETTINGS_URL, takeEarlyResponse(SETTINGS_URL));
    assert.equal(typeof fallback.whatsapp, "string", "los datos de la tienda nunca fallan: salen los de por defecto");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("al abrir, se piden primero las fotos de lo que se ve primero", () => {
  // Portada: el escaparate abre la página; las tarjetas quedan debajo.
  assert.equal(showcasePhotoLoading(0, true), "eager");
  assert.equal(showcasePhotoLoading(3, true), "eager");
  assert.equal(showcasePhotoLoading(4, true), "lazy");
  assert.equal(cardPhotoLoading(0, true), "lazy");
  // Página filtrada: el escaparate está oculto (no descarga nada) y las primeras tarjetas van por delante.
  assert.equal(showcasePhotoLoading(0, false), "lazy");
  assert.equal(cardPhotoLoading(0, false), "first");
  assert.equal(cardPhotoLoading(3, false), "first");
  assert.equal(cardPhotoLoading(4, false), "lazy");

  assert.equal(isUnfiltered(DEFAULT_QUERY), true);
  assert.equal(isUnfiltered({ ...DEFAULT_QUERY, text: "  " }), true);
  assert.equal(isUnfiltered({ ...DEFAULT_QUERY, text: "jabón" }), false);
  assert.equal(isUnfiltered({ ...DEFAULT_QUERY, category: "jabones" }), false);
  assert.equal(isUnfiltered({ ...DEFAULT_QUERY, onSale: true }), false);
});

test("el servidor aplica la misma regla de fotos y adelanta la foto del producto", () => {
  const template = read("index.html");
  /** Campos que el catálogo publicado trae siempre (los exige el cargador de la tienda). */
  const common = { brand: "Núa", category: "jabones", rating: 0, reviews: 0, createdAt: "2026-06-01", tags: [], description: "Hecho a mano." };
  const catalog = {
    categories: [{ id: "jabones", name: "Jabones" }],
    products: [
      {
        ...common,
        id: "p001", slug: "jabon-lavanda", name: "Jabón de lavanda", price: 1290, stock: 9,
        images: ["assets/productos/jabon/grupo.webp", "assets/productos/jabon/lavanda.webp"],
        thumbnail: "assets/productos/jabon/lavanda-min.webp",
        variantName: "Aroma",
        variants: [
          { id: "lavanda", label: "Lavanda", image: "assets/productos/jabon/lavanda.webp" },
          { id: "avena", label: "Avena", image: "assets/productos/jabon/avena.webp" },
        ],
      },
      {
        ...common,
        id: "p002", slug: "jabon-cafe", name: "Jabón de café", price: 1590, stock: 4,
        images: ["assets/productos/cafe/a&b.webp"], thumbnail: "assets/productos/cafe/a-min.webp",
      },
    ],
  };
  const view = readCatalog(catalog, new Date("2026-11-30T12:00:00Z"));
  const origin = "https://nua.pages.dev";

  const home = buildHomePage(template, view, origin, {});
  assert.match(home, /class="showcase__collage" aria-hidden="true"><img class="product-img" [^>]*loading="eager" decoding="async" draggable="false"/);
  assert.equal(/class="product-card__media"[^>]*><img class="product-img" [^>]*loading="eager"/.test(home), false, "en la portada ninguna tarjeta adelanta su foto");
  assert.equal(home.includes('as="image"'), false);

  const category = /** @type {string} */ (buildCategoryPage(template, view, "jabones", origin));
  assert.equal(/class="showcase__collage"[^>]*><img class="product-img" [^>]*loading="eager"/.test(category), false, "el escaparate oculto no descarga fotos");
  assert.match(category, /class="product-card__media"[^>]*><img class="product-img" [^>]*loading="eager" decoding="async" fetchpriority="high"/);

  // La galería enseña la principal (la de grupo) y no repite las fotos de las variantes, que se
  // ven en su fila de la ficha. La principal es la que se adelanta.
  const [soap, coffee] = view.products;
  assert.deepEqual(galleryPhotos(soap), ["assets/productos/jabon/grupo.webp"]);
  assert.deepEqual(variantPhotos(soap), [
    { variantId: "lavanda", label: "Lavanda", src: "assets/productos/jabon/lavanda.webp" },
    { variantId: "avena", label: "Avena", src: "assets/productos/jabon/avena.webp" },
  ]);
  assert.equal(openingPhoto(soap), "assets/productos/jabon/grupo.webp");
  // Si la principal es la foto de una variante, se queda en la galería: es la cara del producto.
  const mainIsVariant = makeProduct({
    id: "gel",
    images: ["coco.webp", "menta.webp", "afiche.webp"],
    variants: [{ id: "coco", label: "Coco", image: "coco.webp" }, { id: "menta", label: "Menta", image: "menta.webp" }],
  });
  assert.deepEqual(galleryPhotos(mainIsVariant), ["coco.webp", "afiche.webp"]);
  // Sin fotos por variante, la galería son todas las del producto.
  assert.deepEqual(galleryPhotos(makeProduct({ id: "t", images: ["a.webp", "b.webp"] })), ["a.webp", "b.webp"]);
  assert.equal(openingPhoto(makeProduct({ id: "x", images: [] })), undefined);
  const page = /** @type {string} */ (buildProductPage(template, view, "jabon-lavanda", origin));
  assert.match(page, /<link rel="preload" as="image" href="assets\/productos\/jabon\/grupo\.webp" fetchpriority="high">/);
  assert.equal((page.match(/as="image"/g) ?? []).length, 1);
  // Va después de <base href="/">: la ruta relativa apunta a la raíz, igual que la de la ficha.
  assert.ok(page.indexOf('<base href="/">') < page.indexOf('as="image"'));
  // Y detrás de los estilos y de los guiones de arranque, que son los que dejan pintar la página: no los adelanta.
  assert.ok(page.lastIndexOf('<link rel="stylesheet"') < page.indexOf('as="image"'));
  assert.ok(page.indexOf('<script src="js/update-boot.js">') < page.indexOf('as="image"'));
  assert.equal(page.includes("<!--ssr:photo-preload-->"), false, "la marca se consume");
  // Una ruta con caracteres especiales no rompe el HTML.
  const other = /** @type {string} */ (buildProductPage(template, view, "jabon-cafe", origin));
  assert.match(other, /<link rel="preload" as="image" href="assets\/productos\/cafe\/a&amp;b\.webp" fetchpriority="high">/);
  // La ficha crea su foto principal con esa misma prioridad.
  assert.ok(read("js/ui/components/gallery.js").includes('loading: "first",'));
});
