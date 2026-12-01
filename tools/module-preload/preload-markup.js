// @ts-check

/**
 * @file Lista de módulos por adelantado, dentro de una página HTML.
 * Responsabilidad única: escribir en el HTML, entre dos marcas, un
 * <link rel="modulepreload"> por cada módulo que la página necesita, y leer
 * de vuelta lo que hay escrito.
 *
 * Funciones puras sobre texto: no leen ni escriben archivos.
 */

/** Marca de inicio del bloque. Lo que sigue en esa línea es un aviso para quien abra el HTML. */
export const BLOCK_START = "<!-- precarga:inicio";

/** Marca de fin del bloque. */
export const BLOCK_END = "<!-- precarga:fin -->";

/** Aviso que acompaña a la marca de inicio. */
const BLOCK_NOTE = "Lista generada por «npm run precarga»: el navegador pide todos los módulos a la vez. No la edites a mano.";

/** <script type="module" src="…"> de la página: su módulo de entrada. */
const ENTRY_SCRIPT = /<script\s+type="module"\s+src="([^"]+)"\s*>/;

/** href de cada <link rel="modulepreload">. */
const PRELOAD_LINK = /<link\s+rel="modulepreload"\s+href="([^"]+)"\s*>/g;

/**
 * Módulo de entrada de una página.
 * @param {string} html
 * @returns {string | null} "js/main.js", o null si la página no carga ningún módulo.
 */
export function entryModuleOf(html) {
  return ENTRY_SCRIPT.exec(html)?.[1] ?? null;
}

/**
 * Posición del bloque dentro del HTML.
 * @param {string} html
 * @returns {{ start: number, end: number, indent: string } | null} null si la página no tiene las marcas.
 */
function locateBlock(html) {
  const start = html.indexOf(BLOCK_START);
  const end = start === -1 ? -1 : html.indexOf(BLOCK_END, start);
  if (start === -1 || end === -1) {
    return null;
  }
  // La sangría de la marca de inicio se repite en cada línea del bloque.
  const lineStart = html.lastIndexOf("\n", start) + 1;
  return { start, end: end + BLOCK_END.length, indent: html.slice(lineStart, start) };
}

/**
 * ¿Tiene la página el bloque donde va la lista?
 * @param {string} html
 * @returns {boolean}
 */
export function hasPreloadBlock(html) {
  return locateBlock(html) !== null;
}

/**
 * Módulos que la página tiene escritos ahora en su bloque.
 * @param {string} html
 * @returns {string[]}
 */
export function preloadedModulesIn(html) {
  const block = locateBlock(html);
  if (block === null) {
    return [];
  }
  const text = html.slice(block.start, block.end);
  return [...text.matchAll(PRELOAD_LINK)].map((match) => match[1]);
}

/**
 * Escribe la lista en el bloque de la página.
 * @param {string} html
 * @param {readonly string[]} modules  Rutas desde la raíz del proyecto, en orden.
 * @returns {string} El HTML con el bloque al día; igual que entró si no tiene las marcas.
 */
export function writePreloads(html, modules) {
  const block = locateBlock(html);
  if (block === null) {
    return html;
  }
  const lines = [
    `${BLOCK_START} · ${BLOCK_NOTE} -->`,
    ...modules.map((path) => `<link rel="modulepreload" href="${path}">`),
    BLOCK_END,
  ];
  return html.slice(0, block.start) + lines.join(`\n${block.indent}`) + html.slice(block.end);
}
