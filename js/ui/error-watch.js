// @ts-check

/**
 * @file Vigía de fallos de la tienda.
 * Responsabilidad única: enterarse de los errores de JavaScript que ocurren
 * mientras alguien usa la tienda y guardarlos hasta que haya a quién
 * entregárselos (js/ui/error-report.js, que llega con las estadísticas).
 *
 * Se pone en marcha antes que nada, para ver también lo que se rompa al
 * arrancar; por eso no importa ningún otro módulo y apenas ocupa.
 */

/**
 * Lo que el vigía vio: un error con su lugar, o el motivo de una promesa
 * rechazada que nadie atendió.
 * @typedef {{ name: string, message: string, source: string, line: number } | { reason: unknown }} SeenError
 */

/**
 * @typedef {Object} ErrorWatch
 * @property {(reason: unknown) => void} note
 *   Apunta un fallo que otro módulo atrapó por su cuenta.
 * @property {(listener: (seen: SeenError) => void) => void} deliverTo
 *   Entrega lo visto hasta ahora y, desde entonces, cada fallo en cuanto ocurra.
 */

/** Fallos que se guardan mientras no hay a quién entregarlos. */
const MAX_WAITING = 10;

/**
 * Empieza a vigilar.
 * @returns {ErrorWatch}
 */
export function watchErrors() {
  /** @type {SeenError[]} */
  const waiting = [];
  /** @type {((seen: SeenError) => void) | null} */
  let listener = null;

  /**
   * @param {SeenError} seen
   * @returns {void}
   */
  function pass(seen) {
    if (listener !== null) {
      listener(seen);
    } else if (waiting.length < MAX_WAITING) {
      waiting.push(seen);
    }
  }

  window.addEventListener("error", (event) => {
    /** @type {unknown} */
    const error = event.error;
    const name = error instanceof Error ? error.name : "";
    pass({ name, message: event.message, source: event.filename, line: event.lineno });
  });

  window.addEventListener("unhandledrejection", (event) => {
    pass({ reason: event.reason });
  });

  return {
    note(reason) {
      pass({ reason });
    },
    deliverTo(nextListener) {
      listener = nextListener;
      for (const seen of waiting.splice(0)) {
        nextListener(seen);
      }
    },
  };
}
