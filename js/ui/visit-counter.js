// @ts-check

/**
 * @file Contador de visitas de la tienda.
 * Responsabilidad única: recibir «pasó esto» de los módulos que observan la
 * tienda y hacerlo llegar al servidor en pocos envíos, o no hacer nada si las
 * visitas de este navegador no deben contarse.
 *
 * Lo que se envía son contadores anónimos (js/domain/analytics-events.js): sin
 * cookies ni identificadores. Aun así no se cuenta a quien tiene activo «No
 * rastrear» o Global Privacy Control, ni al dueño (el navegador donde usa el
 * panel), ni a los programas que recorren la web.
 */

import { MAX_EVENTS_PER_BATCH, normalizeEvent } from "../domain/analytics-events.js";
import { OWNER_STORAGE_KEY } from "../domain/owner-mark.js";
import { mayCountVisits } from "../domain/visit-signals.js";
import { postEvents } from "../data/events-api.js";
import { browserSessionStorage, createVisitMemory } from "../data/visit-memory.js";
import { createBatchQueue } from "../lib/batch-queue.js";

/** @typedef {import("../domain/analytics-events.js").EventKind} EventKind */
/** @typedef {import("../domain/analytics-events.js").StoreEvent} StoreEvent */

/**
 * @typedef {Object} VisitCounter
 * @property {(kind: EventKind, key: string) => void} count
 *   Cuenta un suceso.
 * @property {(flag: string, kind: EventKind, key: string) => void} countOnce
 *   Lo cuenta solo la primera vez que se da en esta visita; `flag` es el nombre con que se recuerda.
 * @property {() => void} flush
 *   Envía ya lo pendiente (antes de que la página se vaya).
 */

/** Tiempo que se juntan sucesos antes de enviarlos, si la página sigue abierta. */
const SEND_DELAY_MS = 8000;

/**
 * Contador que no cuenta: para los navegadores cuyas visitas no se registran.
 * @type {VisitCounter}
 */
const SILENT_COUNTER = Object.freeze({
  count: () => undefined,
  countOnce: () => undefined,
  flush: () => undefined,
});

/**
 * ¿Se usa el panel de la tienda en este navegador?
 * @returns {boolean}
 */
function isOwnerBrowser() {
  try {
    return localStorage.getItem(OWNER_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

/**
 * Lo que este navegador dice de sí mismo.
 * @returns {import("../domain/visit-signals.js").BrowserSignals}
 */
function readBrowserSignals() {
  // Global Privacy Control aún no figura en los tipos del navegador.
  const browser = /** @type {Navigator & { globalPrivacyControl?: boolean }} */ (navigator);
  return {
    userAgent: browser.userAgent,
    webdriver: browser.webdriver === true,
    asksNotToBeTracked: browser.doNotTrack === "1" || browser.globalPrivacyControl === true,
    ownerBrowser: isOwnerBrowser(),
  };
}

/**
 * Crea el contador de esta página.
 * @returns {VisitCounter}
 */
export function createVisitCounter() {
  if (!mayCountVisits(readBrowserSignals())) {
    return SILENT_COUNTER;
  }

  const memory = createVisitMemory(browserSessionStorage());
  /** @type {import("../lib/batch-queue.js").BatchQueue<StoreEvent>} */
  const queue = createBatchQueue({ send: postEvents, maxBatch: MAX_EVENTS_PER_BATCH, delayMs: SEND_DELAY_MS });

  /**
   * @param {EventKind} kind
   * @param {string} key
   * @returns {void}
   */
  function count(kind, key) {
    const event = normalizeEvent({ kind, key });
    if (event !== null) {
      queue.push(event);
    }
  }

  // Al ocultarse la página (cambio de pestaña, salto a WhatsApp, cierre) puede
  // que no haya otra ocasión: se envía lo pendiente.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      queue.flush();
    }
  });
  window.addEventListener("pagehide", () => {
    queue.flush();
  });

  return {
    count,
    countOnce(flag, kind, key) {
      if (memory.firstTime(flag)) {
        count(kind, key);
      }
    },
    flush: queue.flush,
  };
}
