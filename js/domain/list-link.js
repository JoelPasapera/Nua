// @ts-check

/**
 * @file Enlace de una lista ya armada.
 * Responsabilidad única: escribir «Mi lista» como un tramo de dirección, volver
 * a leerlo y decidir, con el catálogo de hoy, qué se puede llevar de él.
 *
 * Sirve para pasar una lista de un teléfono a otro: la tienda le arma el pedido
 * a un cliente, alguien comparte su compra con la familia, o se publica un
 * conjunto de productos («kit de limpieza») con un solo enlace. Quien lo abre
 * ve la lista y decide si la usa.
 *
 * Formato (lo que va detrás de "#/lista/", ver js/core/router.js): un tramo por
 * línea, separados por "/", y dentro de cada tramo sus datos separados por ".":
 *
 *   p005.coco.4/p005.menta.2/p039.2
 *   <producto>.<variante>.<cantidad>     o     <producto>.<cantidad>
 *
 * La forma corta es la de los productos sin opciones (variante «unica»).
 *
 * Solo viajan identificadores y cantidades, nunca nombres ni precios: lo que se
 * enseña y lo que se cobra sale siempre del catálogo de hoy, así que un enlace
 * retocado a mano no puede cambiar un precio. Funciones puras: se prueban en Node.
 */

import { MAX_ORDER_LINES, MAX_PER_LINE_CAP, SINGLE_VARIANT_ID } from "../data/commerce-rules.js";
import { decodeUriPart } from "../lib/uri.js";
import { countItems, normalizeCart } from "./cart.js";

/** @typedef {import("../types.js").CartLine} CartLine */
/** @typedef {import("./catalog-repository.js").CatalogRepository} CatalogRepository */

/** Separa una línea de la siguiente. */
const LINE_SEPARATOR = "/";

/** Separa los datos de una línea: producto, variante y cantidad. */
const FIELD_SEPARATOR = ".";

/**
 * Caracteres que `encodeURIComponent` deja tal cual y que aquí no pueden
 * quedar: el punto separa los datos de una línea, y los demás hacen que una
 * app de mensajería corte el enlace o lo tome por formato (*negrita*,
 * _cursiva_, ~tachado~).
 */
const UNSAFE_IN_LINK = /[.!'()*~_]/g;

/** Una cantidad bien escrita: entero positivo, sin ceros delante ni signos. */
const QUANTITY = /^[1-9][0-9]*$/;

/**
 * @param {string} char  Un solo carácter ASCII.
 * @returns {string}  Su forma "%XX".
 */
function percentEncode(char) {
  const hex = char.charCodeAt(0).toString(16).toUpperCase();
  return `%${hex.padStart(2, "0")}`;
}

/**
 * Un identificador listo para ir dentro del enlace.
 * @param {string} value
 * @returns {string}
 */
function encodeField(value) {
  return encodeURIComponent(value).replace(UNSAFE_IN_LINK, percentEncode);
}

/**
 * Escribe una lista como tramo de dirección.
 * @param {readonly CartLine[]} lines
 * @returns {string | null}  null si la lista está vacía o trae más líneas de las que admite un pedido.
 */
export function encodeListCode(lines) {
  if (lines.length === 0 || lines.length > MAX_ORDER_LINES) {
    return null;
  }

  /** @type {string[]} */
  const segments = [];
  for (const line of lines) {
    const fields = [encodeField(line.productId)];
    // La variante única no se escribe: el enlace queda más corto y se lee mejor.
    if (line.variantId !== SINGLE_VARIANT_ID) {
      fields.push(encodeField(line.variantId));
    }
    fields.push(String(line.qty));
    segments.push(fields.join(FIELD_SEPARATOR));
  }
  return segments.join(LINE_SEPARATOR);
}

/**
 * Lee un tramo: "p005.coco.4" o "p039.2".
 * @param {string} segment
 * @returns {CartLine | null}  null si está mal escrito.
 */
function decodeSegment(segment) {
  const fields = segment.split(FIELD_SEPARATOR);
  if (fields.length !== 2 && fields.length !== 3) {
    return null;
  }

  const qtyText = fields[fields.length - 1];
  if (!QUANTITY.test(qtyText)) {
    return null;
  }
  // Más de lo que ninguna tienda puede fijar por línea no tiene sentido: se recorta
  // aquí (el stock y el máximo de la tienda lo ajustan después).
  const qty = Math.min(Number(qtyText), MAX_PER_LINE_CAP);

  // Un enlace cortado ("%E0%A4") no se puede decodificar: ese tramo no cuenta.
  const productId = decodeUriPart(fields[0]);
  const variantId = fields.length === 3 ? decodeUriPart(fields[1]) : SINGLE_VARIANT_ID;
  if (productId === null || productId === "" || variantId === null || variantId === "") {
    return null;
  }

  return { productId, variantId, qty };
}

/**
 * Lo que se pudo leer de un enlace.
 * @typedef {Object} DecodedList
 * @property {CartLine[]} lines    Líneas legibles, en el orden del enlace.
 * @property {boolean} incomplete  true si algún tramo no se pudo leer o sobraban líneas:
 *   el enlace llegó cortado o lo retocaron a mano.
 */

/**
 * Lee el tramo de dirección de una lista. Nunca lanza: lo que no se entiende
 * se salta y se anota en `incomplete`.
 * @param {string} code
 * @returns {DecodedList}
 */
export function decodeListCode(code) {
  /** @type {CartLine[]} */
  const lines = [];
  let incomplete = false;

  for (const segment of code.split(LINE_SEPARATOR)) {
    // Una barra de más al final (o dos seguidas) no es un error.
    if (segment === "") {
      continue;
    }
    if (lines.length >= MAX_ORDER_LINES) {
      incomplete = true;
      break;
    }
    const line = decodeSegment(segment);
    if (line === null) {
      incomplete = true;
      continue;
    }
    lines.push(line);
  }

  return { lines, incomplete };
}

/**
 * Lo que hoy se puede llevar de una lista compartida.
 * @typedef {Object} SharedListOffer
 * @property {CartLine[]} lines     Lo que se añadiría, ya ajustado al catálogo de hoy.
 * @property {number} units         Unidades que suma.
 * @property {number} missingUnits  Unidades que pedía el enlace y hoy no se pueden llevar.
 * @property {boolean} incomplete   El enlace llegó cortado: puede faltar algo más.
 */

/**
 * Lo que hoy se puede llevar de un enlace de lista; null si no queda nada.
 *
 * Aplica las reglas de siempre (js/domain/cart.js): fuera lo que ya no existe
 * o está agotado, y las cantidades, recortadas al stock y al máximo por línea.
 * @param {string} code
 * @param {CatalogRepository} repository
 * @param {number} maxPerLine  Máximo de unidades por línea que fija la tienda.
 * @returns {SharedListOffer | null}
 */
export function sharedListOffer(code, repository, maxPerLine) {
  const decoded = decodeListCode(code);
  const lines = normalizeCart(decoded.lines, repository, maxPerLine);
  if (lines.length === 0) {
    return null;
  }

  const units = countItems(lines);
  return {
    lines,
    units,
    missingUnits: countItems(decoded.lines) - units,
    incomplete: decoded.incomplete,
  };
}

/**
 * Avisos de lo que la lista traía y hoy no se puede llevar, en frases para
 * quien la abre. Sin avisos, una lista vacía.
 * @param {SharedListOffer} offer
 * @returns {string[]}
 */
export function sharedListNotes(offer) {
  /** @type {string[]} */
  const notes = [];

  if (offer.missingUnits === 1) {
    notes.push("1 unidad de esta lista ya no está disponible.");
  } else if (offer.missingUnits > 1) {
    notes.push(`${offer.missingUnits} unidades de esta lista ya no están disponibles.`);
  }

  if (offer.incomplete) {
    notes.push("El enlace llegó incompleto: puede faltar algún producto.");
  }

  return notes;
}
