// @ts-check

/**
 * @file Pone al día la lista de módulos por adelantado de cada página.
 * Responsabilidad única: leer las páginas del proyecto, calcular qué módulos
 * necesita cada una y escribir la lista donde esa página la guarda: en su
 * HTML (preload-markup.js) o, la tienda, en un módulo aparte (list-module.js).
 *
 * Uso (desde la raíz del proyecto):
 *   npm run precarga            escribe las listas
 *   npm run precarga -- --check no escribe: avisa y termina con error si alguna está desfasada
 *
 * Hay que ejecutarlo cuando se añade, se quita o se mueve un módulo, o cambia
 * un `import`. Si se olvida, `npm test` lo recuerda (tests/module-preload.test.js).
 */

import { readdirSync, readFileSync, writeFileSync } from "node:fs";

import { entryOfListModule, writeModuleList } from "./list-module.js";
import { modulesNeededBy } from "./module-graph.js";
import { entryModuleOf, hasPreloadBlock, writePreloads } from "./preload-markup.js";

/** Raíz del proyecto: dos carpetas por encima de esta. */
const PROJECT_ROOT = new URL("../../", import.meta.url);

/** Módulos que guardan una lista (la tienda la pide después del primer pintado, no desde el HTML). */
const LIST_MODULES = ["js/boot/store-modules.js"];

/**
 * Páginas del proyecto: los HTML de la raíz.
 * @returns {string[]}
 */
function projectPages() {
  return readdirSync(PROJECT_ROOT).filter((name) => name.endsWith(".html")).sort();
}

/**
 * @param {string} relativePath
 * @returns {string}
 */
function readProjectFile(relativePath) {
  return readFileSync(new URL(relativePath, PROJECT_ROOT), "utf8");
}

/**
 * Un archivo con su lista recién calculada.
 * @typedef {Object} FreshList
 * @property {string} text   Contenido del archivo con la lista al día.
 * @property {number} count  Módulos de la lista.
 */

/**
 * El HTML de una página con su lista al día.
 * @param {string} html
 * @returns {FreshList | null} null si la página no lleva lista.
 */
function withFreshPreloads(html) {
  const entry = entryModuleOf(html);
  if (entry === null || !hasPreloadBlock(html)) {
    return null;
  }
  const modules = modulesNeededBy(entry, readProjectFile);
  return { text: writePreloads(html, modules), count: modules.length };
}

/**
 * Un módulo de lista con su lista al día: el módulo de entrada y todo lo que importa.
 * @param {string} source
 * @returns {FreshList | null} null si el archivo no dice de qué módulo parte.
 */
function withFreshList(source) {
  const entry = entryOfListModule(source);
  if (entry === null) {
    return null;
  }
  const modules = [entry, ...modulesNeededBy(entry, readProjectFile)];
  return { text: writeModuleList(source, modules), count: modules.length };
}

/**
 * @returns {void}
 */
function main() {
  const checkOnly = process.argv.includes("--check");
  let outdated = 0;

  /**
   * Compara un archivo con su versión al día y, si hace falta, lo escribe.
   * @param {string} path
   * @param {string} current
   * @param {FreshList | null} fresh
   * @returns {void}
   */
  const bringUpToDate = (path, current, fresh) => {
    if (fresh === null) {
      console.log(`${path}: sin lista de módulos (no tiene las marcas).`);
      return;
    }
    if (fresh.text === current) {
      console.log(`${path}: al día (${fresh.count} módulos).`);
      return;
    }
    outdated += 1;
    if (checkOnly) {
      console.log(`${path}: desfasada. Ejecuta «npm run precarga».`);
      return;
    }
    writeFileSync(new URL(path, PROJECT_ROOT), fresh.text);
    console.log(`${path}: actualizada (${fresh.count} módulos).`);
  };

  for (const page of projectPages()) {
    const current = readProjectFile(page);
    bringUpToDate(page, current, withFreshPreloads(current));
  }
  for (const path of LIST_MODULES) {
    const current = readProjectFile(path);
    bringUpToDate(path, current, withFreshList(current));
  }

  if (checkOnly && outdated > 0) {
    process.exitCode = 1;
  }
}

main();
