// @ts-check

/**
 * @file Qué visitas se cuentan y qué se deduce de lo que hace el cliente.
 * Responsabilidad única: las decisiones de las estadísticas que no dependen
 * del navegador: si esta visita debe contarse, por dónde entró, qué productos
 * acaban de entrar en la lista y cómo se describe un fallo. Funciones puras:
 * se prueban en Node.
 */

import { ERROR_TEXT_MAX, looksAutomated } from "./analytics-events.js";

/** @typedef {import("../types.js").AppState} AppState */
/** @typedef {import("../types.js").CartLine} CartLine */

/**
 * Lo que el navegador dice de sí mismo.
 * @typedef {Object} BrowserSignals
 * @property {string} userAgent
 * @property {boolean} webdriver           Lo maneja un programa, no una persona.
 * @property {boolean} asksNotToBeTracked  Tiene activo «No rastrear» o Global Privacy Control.
 * @property {boolean} ownerBrowser        En este navegador se usa el panel de la tienda.
 */

/**
 * Un fallo tal como lo ve el navegador.
 * @typedef {Object} ErrorSighting
 * @property {string} name     "TypeError"; "" si no se sabe.
 * @property {string} message
 * @property {string} source   Dirección del archivo donde ocurrió; "" si no se sabe.
 * @property {number} line     0 si no se sabe.
 */

/**
 * ¿Se cuenta lo que pase en este navegador?
 *
 * No, si quien visita pidió que no se le siga (aunque aquí no se sigue a
 * nadie: solo se suman contadores), si es el dueño probando su tienda o si es
 * un programa.
 * @param {BrowserSignals} signals
 * @returns {boolean}
 */
export function mayCountVisits(signals) {
  if (signals.asksNotToBeTracked || signals.ownerBrowser || signals.webdriver) {
    return false;
  }
  return !looksAutomated(signals.userAgent);
}

/**
 * Por dónde entró la visita: la ficha de un producto, una categoría o la portada.
 * @param {Pick<AppState, "route" | "query">} state  El estado al arrancar la tienda.
 * @returns {"portada" | "categoria" | "producto"}
 */
export function entryOf(state) {
  if (state.route.name === "product") {
    return "producto";
  }
  if (state.query.category !== "") {
    return "categoria";
  }
  return "portada";
}

/**
 * Productos que están en la lista nueva y no estaban en la anterior. Subir la
 * cantidad de uno que ya estaba, o añadirle otro aroma, no cuenta de nuevo.
 * @param {readonly CartLine[]} previous
 * @param {readonly CartLine[]} next
 * @returns {string[]}  ids de producto, sin repetir.
 */
export function productsAdded(previous, next) {
  const before = new Set(previous.map((line) => line.productId));
  /** @type {string[]} */
  const added = [];
  for (const line of next) {
    if (!before.has(line.productId) && !added.includes(line.productId)) {
      added.push(line.productId);
    }
  }
  return added;
}

/**
 * ¿Se envió el pedido desde la página que está abierta ahora? Los pedidos de
 * otras visitas siguen guardados en el navegador, pero ya se contaron entonces.
 * @param {number} sentAt       Momento del envío (ms).
 * @param {number} pageOpenedAt Momento en que se abrió esta página (ms; performance.timeOrigin).
 * @returns {boolean}
 */
export function sentDuringThisPage(sentAt, pageOpenedAt) {
  return sentAt >= pageOpenedAt;
}

/** Primera dirección con línea de una traza: "https://tienda/js/ui/x.js:10:5". */
const STACK_LOCATION = /(https?:\/\/[^\s()]+?):(\d+):\d+/;

/**
 * Lo que se sabe de una promesa rechazada sin que nadie la atendiera.
 * @param {unknown} reason  El motivo del rechazo.
 * @returns {ErrorSighting | null}  null si no es un error (cualquier otro valor no dice nada útil).
 */
export function sightingFromReason(reason) {
  if (typeof reason !== "object" || reason === null) {
    return null;
  }
  const { name, message, stack } = /** @type {Record<string, unknown>} */ (reason);
  if (typeof message !== "string") {
    return null;
  }
  const location = typeof stack === "string" ? STACK_LOCATION.exec(stack) : null;
  return {
    name: typeof name === "string" ? name : "",
    message,
    source: location === null ? "" : location[1],
    line: location === null ? 0 : Number(location[2]),
  };
}

/**
 * Mensajes de fallos que no son de la tienda. Cada elemento es un trozo de
 * expresión regular que se busca en el nombre o en el mensaje del error.
 */
const NOT_A_BUG_MARKS = [
  // Un aviso del navegador que no rompe nada.
  "ResizeObserver loop",
  // Se cortó la red (así lo dicen Chrome, Firefox y Safari).
  "Failed to fetch",
  "NetworkError",
  "Load failed",
  "network connection was lost",
  // No llegó un módulo: también es la red.
  "dynamically imported module",
  "Importing a module script failed",
  // La persona canceló algo (compartir, una descarga).
  "AbortError",
  "aborted",
];

const NOT_A_BUG = new RegExp(NOT_A_BUG_MARKS.join("|"), "i");

/**
 * Nombre y mensaje de un fallo en una sola frase, sin el «Uncaught» del navegador.
 * @param {string} name
 * @param {string} message
 * @returns {string}  "" si no hay nada que contar.
 */
function nameAndMessage(name, message) {
  const text = message.replace(/^Uncaught\s+/, "").trim();
  if (text === "" || text === "Script error." || NOT_A_BUG.test(text) || NOT_A_BUG.test(name)) {
    return "";
  }
  const alreadyNamed = name === "" || text.startsWith(name);
  return alreadyNamed ? text : `${name}: ${text}`;
}

/**
 * Describe un fallo de la tienda para contarlo: "TypeError: x is not a
 * function (product-grid.js:120)".
 *
 * Solo cuentan los fallos del código de la tienda. Los de extensiones del
 * navegador, o los de guiones que otras aplicaciones inyectan en la página
 * (los navegadores internos de algunas redes sociales lo hacen), ocurren en
 * otros archivos y se ignoran.
 * @param {ErrorSighting} sighting
 * @param {string} origin  Origen de la tienda ("https://nua-oficial.pages.dev").
 * @returns {string | null}  null si no hay que contarlo.
 */
export function describeError(sighting, origin) {
  const codeRoot = `${origin}/js/`;
  if (!sighting.source.startsWith(codeRoot)) {
    return null;
  }
  const what = nameAndMessage(sighting.name, sighting.message);
  if (what === "") {
    return null;
  }

  // Del archivo basta el nombre, sin carpetas ni parámetros.
  const path = sighting.source.split(/[?#]/)[0];
  const file = path.slice(path.lastIndexOf("/") + 1);
  const where = sighting.line > 0 ? ` (${file}:${sighting.line})` : ` (${file})`;
  // Si hay que recortar, se recorta el mensaje: el lugar es lo que permite encontrar el fallo.
  return what.slice(0, ERROR_TEXT_MAX - where.length) + where;
}

/**
 * Describe por qué la tienda no llegó a arrancar.
 * @param {unknown} error  Lo que rechazó la carga de la tienda.
 * @returns {string | null}  null si fue la red (no es un fallo de la tienda).
 */
export function describeStartFailure(error) {
  const sighting = sightingFromReason(error);
  if (sighting === null) {
    return null;
  }
  const what = nameAndMessage(sighting.name, sighting.message);
  if (what === "") {
    return null;
  }
  return `La tienda no arrancó: ${what}`.slice(0, ERROR_TEXT_MAX);
}
