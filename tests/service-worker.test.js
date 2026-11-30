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

import { pathToHash } from "../js/core/router.js";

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

test("el panel de administración y la API nunca se sirven desde la caché", () => {
  // El panel edita el catálogo: una copia vieja haría perder cambios. La API cobra y registra pedidos.
  assert.match(SERVICE_WORKER, /if \(isAdmin\(url\) \|\| url\.pathname\.includes\("\/api\/"\)\) \{\s*return;\s*\}/);
  assert.ok(SERVICE_WORKER.includes('url.pathname.endsWith("/admin")'), "Cloudflare Pages sirve el panel en /admin");
});
