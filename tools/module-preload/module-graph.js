// @ts-check

/**
 * @file Grafo de módulos de una página.
 * Responsabilidad única: leer qué módulos importa cada archivo JavaScript y
 * reunir, partiendo del módulo de entrada de una página, todos los que el
 * navegador necesita para arrancarla.
 *
 * Para qué sirve: sin ayuda, el navegador descubre los módulos por rondas
 * (descarga uno, lo lee, ve qué importa, pide esos, y así). Con la lista
 * completa escrita en el HTML (<link rel="modulepreload">) los pide todos a la
 * vez. La lista la calcula este archivo; no se mantiene a mano.
 *
 * No depende de Node: quien lo usa le pasa una función que lee archivos, así
 * que se prueba y se comprueba con tipos como el resto del proyecto.
 *
 * El lector de código está escrito desde cero y es deliberadamente pequeño:
 * no entiende todo JavaScript, solo lo necesario para no confundir un
 * `import` de verdad con uno que aparece dentro de un comentario, de un texto
 * entre comillas, de una plantilla o de una expresión regular.
 */

/**
 * Una pieza de código con significado.
 * - word:       nombre, palabra reservada o número.
 * - string:     texto entre comillas simples o dobles (`value` es su contenido).
 * - template:   plantilla entre acentos graves (su texto se descarta).
 * - regex:      expresión regular literal (su contenido se descarta).
 * - punctuator: cualquier otro signo, de uno en uno.
 * @typedef {Object} Token
 * @property {"word" | "string" | "template" | "regex" | "punctuator"} kind
 * @property {string} value
 */

/**
 * Lo que importa un archivo.
 * @typedef {Object} ModuleImports
 * @property {string[]} fixed    Importaciones fijas (`import … from`, `export … from`): se necesitan para arrancar.
 * @property {string[]} lazy     Importaciones a demanda (`import("…")`): se piden más tarde, si hacen falta.
 */

/**
 * Palabras tras las que una barra «/» empieza una expresión regular.
 * Tras cualquier otra palabra (un nombre, un número) es una división.
 */
const WORDS_BEFORE_EXPRESSION = new Set([
  "return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw", "case", "do", "else", "yield", "await",
]);

/**
 * ¿Puede empezar un nombre con este carácter?
 * Los caracteres no ASCII (ñ, tildes) cuentan como letras.
 * @param {string} char
 * @returns {boolean}
 */
function startsWord(char) {
  return /[A-Za-z0-9_$]/.test(char) || char.charCodeAt(0) > 127;
}

/**
 * Parte el código en piezas, sin espacios ni comentarios.
 * @param {string} source
 * @returns {Token[]}
 */
export function tokenize(source) {
  /** @type {Token[]} */
  const tokens = [];
  let position = 0;

  /**
   * ¿Empieza aquí una expresión regular? Depende de lo que haya justo antes.
   * @returns {boolean}
   */
  function regexCanStartHere() {
    const previous = tokens[tokens.length - 1];
    if (previous === undefined) {
      return true;
    }
    if (previous.kind === "word") {
      return WORDS_BEFORE_EXPRESSION.has(previous.value);
    }
    if (previous.kind === "punctuator") {
      // Tras «)» o «]» hay un valor: la barra divide.
      return previous.value !== ")" && previous.value !== "]";
    }
    return false;
  }

  /**
   * Lee un texto entre comillas; `position` está en la comilla que lo abre.
   * @param {string} quote
   * @returns {string} Contenido, sin las comillas.
   */
  function readString(quote) {
    const start = position + 1;
    position = start;
    while (position < source.length && source[position] !== quote && source[position] !== "\n") {
      // La barra invertida protege al carácter siguiente (una comilla, otra barra).
      position += source[position] === "\\" ? 2 : 1;
    }
    const content = source.slice(start, position);
    position += 1;
    return content;
  }

  /**
   * Salta una plantilla; `position` está en el acento grave que la abre.
   * El texto se descarta, pero el código de cada `${…}` se lee igual que el resto.
   */
  function readTemplate() {
    position += 1;
    while (position < source.length && source[position] !== "`") {
      if (source[position] === "\\") {
        position += 2;
      } else if (source[position] === "$" && source[position + 1] === "{") {
        position += 2;
        readCode(true);
      } else {
        position += 1;
      }
    }
    position += 1;
  }

  /**
   * Intenta leer una expresión regular; `position` está en la barra que la abre.
   * @returns {boolean} false si no lo era (no se cierra en la misma línea): entonces la barra es una división.
   */
  function readRegex() {
    let cursor = position + 1;
    let insideClass = false;
    while (cursor < source.length && source[cursor] !== "\n") {
      const char = source[cursor];
      if (char === "\\") {
        cursor += 2;
        continue;
      }
      if (char === "[") {
        insideClass = true;
      } else if (char === "]") {
        insideClass = false;
      } else if (char === "/" && !insideClass) {
        // Cierre: detrás pueden venir las banderas (g, i, u…).
        cursor += 1;
        while (cursor < source.length && /[a-z]/i.test(source[cursor])) {
          cursor += 1;
        }
        position = cursor;
        return true;
      }
      cursor += 1;
    }
    return false;
  }

  /**
   * Lee código hasta el final o, dentro de un `${…}` de plantilla, hasta la
   * llave que lo cierra.
   * @param {boolean} insideTemplate
   */
  function readCode(insideTemplate) {
    let openBraces = 0;
    while (position < source.length) {
      const char = source[position];
      const next = source[position + 1];

      if (/\s/.test(char)) {
        position += 1;
      } else if (char === "/" && next === "/") {
        const lineEnd = source.indexOf("\n", position);
        position = lineEnd === -1 ? source.length : lineEnd;
      } else if (char === "/" && next === "*") {
        const commentEnd = source.indexOf("*/", position + 2);
        position = commentEnd === -1 ? source.length : commentEnd + 2;
      } else if (char === '"' || char === "'") {
        tokens.push({ kind: "string", value: readString(char) });
      } else if (char === "`") {
        readTemplate();
        tokens.push({ kind: "template", value: "" });
      } else if (char === "/" && regexCanStartHere() && readRegex()) {
        tokens.push({ kind: "regex", value: "" });
      } else if (startsWord(char)) {
        const start = position;
        while (position < source.length && startsWord(source[position])) {
          position += 1;
        }
        tokens.push({ kind: "word", value: source.slice(start, position) });
      } else {
        if (insideTemplate && char === "}" && openBraces === 0) {
          position += 1;
          return;
        }
        if (char === "{") {
          openBraces += 1;
        } else if (char === "}") {
          openBraces -= 1;
        }
        tokens.push({ kind: "punctuator", value: char });
        position += 1;
      }
    }
  }

  readCode(false);
  return tokens;
}

/**
 * @param {Token | undefined} token
 * @param {Token["kind"]} kind
 * @param {string} [value]
 * @returns {boolean}
 */
function is(token, kind, value) {
  return token !== undefined && token.kind === kind && (value === undefined || token.value === value);
}

/**
 * Tras un `import` con nombres (`import a, { b } from "x"`), busca el `from`
 * seguido del texto con la ruta.
 * @param {readonly Token[]} tokens
 * @param {number} start  Posición de la primera pieza tras `import`.
 * @returns {string | null}
 */
function sourceAfterBindings(tokens, start) {
  for (let index = start; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (is(token, "punctuator", ";")) {
      return null;
    }
    if (is(token, "word", "from") && is(tokens[index + 1], "string")) {
      return tokens[index + 1].value;
    }
  }
  return null;
}

/**
 * Tras un `export`, devuelve la ruta si es una reexportación
 * (`export { a } from "x"`, `export * from "x"`, `export * as n from "x"`).
 * @param {readonly Token[]} tokens
 * @param {number} start  Posición de la primera pieza tras `export`.
 * @returns {string | null}
 */
function sourceOfReexport(tokens, start) {
  let index = start;
  if (is(tokens[index], "punctuator", "*")) {
    index += 1;
    if (is(tokens[index], "word", "as")) {
      index += 2;
    }
  } else if (is(tokens[index], "punctuator", "{")) {
    while (index < tokens.length && !is(tokens[index], "punctuator", "}")) {
      index += 1;
    }
    index += 1;
  } else {
    // `export const`, `export function`, `export default`…: declara algo propio.
    return null;
  }
  if (is(tokens[index], "word", "from") && is(tokens[index + 1], "string")) {
    return tokens[index + 1].value;
  }
  return null;
}

/**
 * Lo que importa un archivo, en el orden en que aparece.
 * @param {string} source  Código del módulo.
 * @returns {ModuleImports}
 */
export function importsOf(source) {
  const tokens = tokenize(source);
  /** @type {ModuleImports} */
  const imports = { fixed: [], lazy: [] };

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    const isProperty = is(tokens[index - 1], "punctuator", ".");
    if (token.kind !== "word" || isProperty) {
      continue;
    }
    const next = tokens[index + 1];

    if (token.value === "import") {
      if (is(next, "punctuator", ".")) {
        // import.meta: no importa nada.
        continue;
      }
      if (is(next, "punctuator", "(")) {
        if (is(tokens[index + 2], "string")) {
          imports.lazy.push(tokens[index + 2].value);
        }
        continue;
      }
      const path = is(next, "string") ? next.value : sourceAfterBindings(tokens, index + 1);
      if (path !== null) {
        imports.fixed.push(path);
      }
    } else if (token.value === "export") {
      const path = sourceOfReexport(tokens, index + 1);
      if (path !== null) {
        imports.fixed.push(path);
      }
    }
  }
  return imports;
}

/**
 * Ruta de un módulo importado, desde la raíz del proyecto.
 * @param {string} importer   Archivo que importa: "js/ui/product-grid.js".
 * @param {string} specifier  Lo que escribe en su import: "../lib/dom.js".
 * @returns {string}          "js/lib/dom.js"
 * @throws {Error} Si la ruta no es relativa o se sale del proyecto: el navegador no sabría resolverla.
 */
export function resolveImport(importer, specifier) {
  if (!specifier.startsWith("./") && !specifier.startsWith("../")) {
    throw new Error(`${importer} importa "${specifier}", que no es una ruta relativa`);
  }
  const segments = importer.split("/");
  // Se parte de la carpeta del archivo que importa.
  segments.pop();
  for (const part of specifier.split("/")) {
    if (part === "..") {
      if (segments.length === 0) {
        throw new Error(`${importer} importa "${specifier}", que se sale del proyecto`);
      }
      segments.pop();
    } else if (part !== ".") {
      segments.push(part);
    }
  }
  return segments.join("/");
}

/**
 * Todos los módulos que una página necesita para arrancar, sin contar el de
 * entrada. Van por cercanía al módulo de entrada (primero lo que importa él,
 * luego lo que importan esos…) y, a igual distancia, en el orden en que
 * aparecen: así la lista no cambia si no cambia el código.
 * @param {string} entry                          Módulo de entrada: "js/main.js".
 * @param {(path: string) => string} readSource   Lee un archivo del proyecto.
 * @returns {string[]}
 */
export function modulesNeededBy(entry, readSource) {
  /** @type {Set<string>} */
  const seen = new Set([entry]);
  const queue = [entry];

  // La cola crece mientras se recorre: cada módulo añade los suyos al final.
  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    for (const specifier of importsOf(readSource(current)).fixed) {
      const path = resolveImport(current, specifier);
      if (!seen.has(path)) {
        seen.add(path);
        queue.push(path);
      }
    }
  }
  return queue.slice(1);
}
