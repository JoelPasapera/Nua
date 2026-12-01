// @ts-check

/**
 * @file Lista de módulos por adelantado, dentro de un módulo JavaScript.
 * Responsabilidad única: escribir, entre dos marcas de un archivo .js, la
 * lista de módulos que una página pide de una vez al arrancar, y leer de
 * vuelta lo que hay escrito.
 *
 * Es la variante para la tienda, que pide sus módulos después del primer
 * pintado (js/main.js): la lista no puede ir en el HTML, porque el navegador
 * la pediría nada más verla. Las páginas que sí la llevan en el HTML usan
 * preload-markup.js.
 *
 * El archivo dice de qué módulo parte su lista (`export const …_ENTRY = "…"`)
 * y la guarda en una constante (`export const … = Object.freeze([ … ])`).
 * Funciones puras sobre texto: no leen ni escriben archivos.
 */

/** Marca de inicio de la lista. */
export const LIST_START = "// precarga:inicio";

/** Marca de fin de la lista. */
export const LIST_END = "// precarga:fin";

/** `export const STORE_ENTRY = "js/store-app.js";` */
const ENTRY_DECLARATION = /export const \w+_ENTRY = "([^"]+)";/;

/** `export const STORE_MODULES = Object.freeze([` */
const LIST_DECLARATION = /export const (\w+) = Object\.freeze\(\[/;

/** Cada ruta de la lista, en su línea. */
const LISTED_PATH = /^\s*"([^"]+)",$/gm;

/**
 * Lo que hay entre las marcas.
 * @param {string} source
 * @returns {{ start: number, end: number, text: string } | null} null si el archivo no tiene las marcas.
 */
function locateList(source) {
  const start = source.indexOf(LIST_START);
  const end = start === -1 ? -1 : source.indexOf(LIST_END, start);
  if (start === -1 || end === -1) {
    return null;
  }
  return { start, end: end + LIST_END.length, text: source.slice(start, end) };
}

/**
 * Módulo del que parte la lista del archivo.
 * @param {string} source
 * @returns {string | null} "js/store-app.js", o null si el archivo no lo declara.
 */
export function entryOfListModule(source) {
  return ENTRY_DECLARATION.exec(source)?.[1] ?? null;
}

/**
 * Módulos que el archivo tiene escritos ahora.
 * @param {string} source
 * @returns {string[]}
 */
export function modulesListedIn(source) {
  const list = locateList(source);
  if (list === null) {
    return [];
  }
  return [...list.text.matchAll(LISTED_PATH)].map((match) => match[1]);
}

/**
 * Escribe la lista en el archivo.
 * @param {string} source
 * @param {readonly string[]} modules  Rutas desde la raíz del proyecto, en orden.
 * @returns {string} El archivo con la lista al día; igual que entró si no tiene las marcas o la constante.
 */
export function writeModuleList(source, modules) {
  const list = locateList(source);
  const name = list === null ? undefined : LIST_DECLARATION.exec(list.text)?.[1];
  if (list === null || name === undefined) {
    return source;
  }
  const lines = [
    LIST_START,
    `export const ${name} = Object.freeze([`,
    ...modules.map((path) => `  "${path}",`),
    "]);",
    LIST_END,
  ];
  return source.slice(0, list.start) + lines.join("\n") + source.slice(list.end);
}
