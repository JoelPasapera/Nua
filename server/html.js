// @ts-check

/**
 * @file HTML escrito desde el servidor.
 * Responsabilidad única: escribir etiquetas con sus atributos y textos
 * escapados, para que ningún dato del catálogo (un nombre con "<", unas
 * comillas) pueda romper la página ni inyectar HTML. Funciones puras.
 */

/** Caracteres con significado en HTML, y sus entidades. */
const HTML_ESCAPES = /** @type {const} */ ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" });

/** Etiquetas sin contenido ni cierre. */
const VOID_TAGS = new Set(["base", "img", "link", "meta"]);

/**
 * @param {string} text
 * @returns {string}
 */
export function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[/** @type {keyof typeof HTML_ESCAPES} */ (char)]);
}

/**
 * Valor de un atributo: texto o número se escriben; `true` deja el atributo sin
 * valor ("hidden"); `false`, `null` y `undefined` lo omiten.
 * @typedef {string | number | boolean | null | undefined} AttributeValue
 */

/**
 * Escribe una etiqueta.
 * @param {string} name
 * @param {Record<string, AttributeValue>} attributes
 * @param {string} [inner]  HTML de dentro, ya seguro: texto pasado por escapeHtml() u otras llamadas a tag().
 * @returns {string}
 */
export function tag(name, attributes, inner = "") {
  let opening = `<${name}`;
  for (const [attribute, value] of Object.entries(attributes)) {
    if (value === false || value === null || value === undefined) {
      continue;
    }
    opening += value === true ? ` ${attribute}` : ` ${attribute}="${escapeHtml(String(value))}"`;
  }
  return VOID_TAGS.has(name) ? `${opening}>` : `${opening}>${inner}</${name}>`;
}

/**
 * Coloca contenido en una marca de inserción ("<!--ssr:grid-->").
 *
 * Se usa una función de reemplazo a propósito: con un texto, String.replace
 * interpreta "$&", "$`" o "$1" dentro del contenido, y un producto llamado
 * «Pack $& ahorro» duplicaría trozos de la página.
 * @param {string} html
 * @param {string} marker
 * @param {string} content
 * @returns {string}
 */
export function fillMarker(html, marker, content) {
  return html.replace(marker, () => content);
}

/**
 * Pone o quita un atributo sin valor (p. ej. "hidden") en la etiqueta que lleva
 * un atributo-gancho (p. ej. "data-showcase"), sin copiar aquí el resto de la etiqueta.
 * @param {string} html
 * @param {string} hook       Atributo que identifica la etiqueta en index.html.
 * @param {string} attribute  Atributo a poner o quitar.
 * @param {boolean} on
 * @returns {string}
 */
export function setBooleanAttribute(html, hook, attribute, on) {
  const tagPattern = new RegExp(`<[a-z][^<>]*\\s${hook}(?=[\\s>=])[^<>]*>`);
  return html.replace(tagPattern, (found) => {
    const without = found.replace(new RegExp(`\\s${attribute}(?=[\\s>])`), "");
    return on ? `${without.slice(0, -1)} ${attribute}>` : without;
  });
}
