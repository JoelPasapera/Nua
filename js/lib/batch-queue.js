// @ts-check

/**
 * @file Cola que envía por lotes.
 * Responsabilidad única: juntar durante un rato lo que se le va dando y
 * entregarlo de una vez, en grupos de un tamaño máximo. Sirve para avisar al
 * servidor con pocas peticiones en lugar de una por cada cosa que pasa.
 */

/**
 * Temporizadores que usa la cola (los del navegador; en las pruebas, unos de mentira).
 * @typedef {Object} QueueTimers
 * @property {(run: () => void, delayMs: number) => number} set
 * @property {(id: number) => void} clear
 */

/**
 * @template T
 * @typedef {Object} BatchQueueOptions
 * @property {(items: T[]) => void} send  Recibe cada lote.
 * @property {number} maxBatch            Elementos por lote, como mucho.
 * @property {number} delayMs             Espera desde el primer elemento pendiente hasta el envío.
 * @property {QueueTimers} [timers]
 */

/**
 * @template T
 * @typedef {Object} BatchQueue
 * @property {(item: T) => void} push  Añade un elemento; se enviará solo.
 * @property {() => void} flush        Envía ya todo lo pendiente.
 * @property {() => number} size       Elementos pendientes.
 */

/** @type {QueueTimers} */
const browserTimers = {
  set: (run, delayMs) => window.setTimeout(run, delayMs),
  clear: (id) => window.clearTimeout(id),
};

/**
 * Crea una cola por lotes.
 * @template T
 * @param {BatchQueueOptions<T>} options
 * @returns {BatchQueue<T>}
 */
export function createBatchQueue(options) {
  const timers = options.timers ?? browserTimers;
  /** @type {T[]} */
  let pending = [];
  /** @type {number | null} */
  let timer = null;

  function flush() {
    if (timer !== null) {
      timers.clear(timer);
      timer = null;
    }
    const items = pending;
    pending = [];
    for (let start = 0; start < items.length; start += options.maxBatch) {
      options.send(items.slice(start, start + options.maxBatch));
    }
  }

  /** @param {T} item */
  function push(item) {
    pending.push(item);
    if (pending.length >= options.maxBatch) {
      flush();
      return;
    }
    if (timer === null) {
      timer = timers.set(flush, options.delayMs);
    }
  }

  return { push, flush, size: () => pending.length };
}
