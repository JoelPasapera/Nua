// @ts-check

/**
 * @file Qué se cuenta en las estadísticas de la tienda.
 * Responsabilidad única: definir los pocos sucesos que la tienda cuenta y
 * dejar cada uno en una forma segura de guardar.
 *
 * Son contadores, no un registro de personas: no hay cookies, ni
 * identificadores, ni direcciones. De cada suceso se guarda el tipo y un dato
 * corto (qué producto, qué búsqueda), y el servidor solo suma «uno más hoy».
 *
 *   session       alguien abrió la tienda (una vez por pestaña). Dato: por dónde entró.
 *   funnel        un paso hacia el pedido, una vez por visita: añadió algo a su
 *                 lista, abrió la lista, envió el pedido.
 *   view          se abrió la ficha de un producto. Dato: su id.
 *   add           se añadió un producto a la lista. Dato: su id.
 *   search-empty  una búsqueda que no encontró nada. Dato: lo buscado.
 *   error         un fallo de la tienda en el navegador. Dato: el mensaje.
 *
 * Lo usan la tienda (antes de enviar) y el servidor (antes de guardar): lo que
 * no pase por aquí no se cuenta. Funciones puras: se prueban en Node.
 */

/** @typedef {"session" | "funnel" | "view" | "add" | "search-empty" | "error"} EventKind */

/**
 * Un suceso listo para contar.
 * @typedef {Object} StoreEvent
 * @property {EventKind} kind
 * @property {string} key
 */

/** Por dónde entró la visita. */
export const SESSION_KEYS = Object.freeze(["portada", "categoria", "producto"]);

/** Pasos hacia el pedido, en orden. */
export const FUNNEL_KEYS = Object.freeze(["lista", "abrir", "pedido"]);

/** Largo máximo de una búsqueda guardada. */
export const SEARCH_TEXT_MAX = 40;

/** Largo máximo del mensaje de un error. */
export const ERROR_TEXT_MAX = 140;

/** Sucesos que se aceptan en un mismo envío. */
export const MAX_EVENTS_PER_BATCH = 20;

/**
 * Dato bajo el que el servidor cuenta lo que ya no cabe como fila propia
 * (demasiados datos distintos en un día). Lleva paréntesis, que ningún dato
 * limpio puede tener: no se confunde con un producto ni con una búsqueda.
 */
export const OVERFLOW_LABEL_KEY = "(otros)";

/** Id de producto: letras, números, guion y guion bajo. */
const PRODUCT_ID = /^[A-Za-z0-9_-]{1,40}$/;

/**
 * Cómo se presentan los programas que recorren la web solos. Cada elemento es
 * un trozo de expresión regular que se busca en su identificación.
 *
 * "bot" solo cuenta pegado a un signo o al final ("Googlebot/2.1", "bingbot;"):
 * hay teléfonos cuyo modelo lo lleva dentro del nombre ("CUBOT X19").
 */
const AUTOMATED_AGENT_MARKS = [
  // Buscadores y otros rastreadores.
  "bot[/;)]",
  "bot$",
  "crawl",
  "spider",
  "slurp",
  // Vistas previas de enlaces.
  "facebookexternalhit",
  // Navegadores sin ventana y medidores de velocidad.
  "headless",
  "lighthouse",
  "pagespeed",
  "phantomjs",
  // Vigilantes de que la web sigue en pie.
  "pingdom",
  "uptimerobot",
  // Programas que piden páginas sin ser un navegador.
  "^curl/",
  "^wget/",
  "python-requests",
  "scrapy",
];

const AUTOMATED_AGENT = new RegExp(AUTOMATED_AGENT_MARKS.join("|"), "i");

/**
 * ¿Quien se presenta así es un programa y no una persona? Sus visitas no se cuentan.
 * @param {string} userAgent  Cabecera User-Agent (o navigator.userAgent).
 * @returns {boolean}
 */
export function looksAutomated(userAgent) {
  return userAgent.trim() === "" || AUTOMATED_AGENT.test(userAgent);
}

/**
 * Deja una búsqueda lista para contarla junto a las iguales: en minúsculas,
 * sin signos y sin espacios de sobra. "  Jabón   de AVENA!! " → "jabón de avena".
 * @param {string} text
 * @returns {string} "" si no queda nada que merezca contarse.
 */
export function normalizeSearchText(text) {
  const clean = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SEARCH_TEXT_MAX)
    .trim();
  return clean.length >= 2 ? clean : "";
}

/**
 * Deja el mensaje de un error en una sola línea corta.
 * @param {string} text
 * @returns {string}
 */
export function normalizeErrorText(text) {
  return text.replace(/\s+/g, " ").trim().slice(0, ERROR_TEXT_MAX).trim();
}

/**
 * Comprueba y limpia un suceso. Lo que no encaje se descarta.
 * @param {unknown} raw
 * @returns {StoreEvent | null}
 */
export function normalizeEvent(raw) {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }
  const { kind, key } = /** @type {Record<string, unknown>} */ (raw);
  if (typeof key !== "string") {
    return null;
  }

  switch (kind) {
    case "session":
      return SESSION_KEYS.includes(key) ? { kind, key } : null;
    case "funnel":
      return FUNNEL_KEYS.includes(key) ? { kind, key } : null;
    case "view":
    case "add":
      return PRODUCT_ID.test(key) ? { kind, key } : null;
    case "search-empty": {
      const text = normalizeSearchText(key);
      return text === "" ? null : { kind, key: text };
    }
    case "error": {
      const text = normalizeErrorText(key);
      return text === "" ? null : { kind, key: text };
    }
    default:
      return null;
  }
}

/**
 * Limpia un envío entero: como mucho MAX_EVENTS_PER_BATCH sucesos válidos.
 * @param {unknown} raw  Lo que llegó en `events`.
 * @returns {StoreEvent[]}
 */
export function normalizeBatch(raw) {
  if (!Array.isArray(raw)) {
    return [];
  }
  /** @type {StoreEvent[]} */
  const events = [];
  for (const item of raw.slice(0, MAX_EVENTS_PER_BATCH)) {
    const event = normalizeEvent(item);
    if (event !== null) {
      events.push(event);
    }
  }
  return events;
}
