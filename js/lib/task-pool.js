// @ts-check

/**
 * @file Trabajos en paralelo con un límite.
 * Responsabilidad única: aplicar una función asíncrona a una lista con como
 * mucho `limit` tareas a la vez, conservando el orden de los resultados.
 * Sirve para descargas y subidas: con red, esperar una tras otra desperdicia
 * casi todo el tiempo en latencia; todas a la vez satura el navegador o el
 * servidor.
 */

/**
 * @template T, R
 * @param {readonly T[]} items
 * @param {number} limit  Tareas simultáneas (1 o más).
 * @param {(item: T, index: number) => Promise<R>} task
 * @param {(done: number, total: number) => void} [onProgress]  Tras cada tarea terminada.
 * @returns {Promise<R[]>}  En el mismo orden que `items`. Si una tarea falla, falla todo
 *   y no se empieza ninguna más (las que ya estaban en marcha terminan solas).
 */
export async function mapWithConcurrency(items, limit, task, onProgress) {
  /** @type {R[]} */
  const results = new Array(items.length);
  let next = 0;
  let done = 0;
  /** Una tarea falló: quien llamó ya recibió el error, así que no tiene sentido seguir empezando otras. */
  let failed = false;

  async function worker() {
    while (next < items.length && !failed) {
      const index = next;
      next += 1;
      try {
        results[index] = await task(items[index], index);
      } catch (error) {
        failed = true;
        throw error;
      }
      done += 1;
      onProgress?.(done, items.length);
    }
  }

  const workers = [];
  for (let count = 0; count < Math.min(Math.max(limit, 1), items.length); count += 1) {
    workers.push(worker());
  }
  await Promise.all(workers);
  return results;
}
