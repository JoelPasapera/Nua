// @ts-check

/**
 * @file Retardo de llamadas (debounce).
 * Responsabilidad única: agrupar llamadas seguidas en una sola, tras un silencio.
 */

/**
 * @template {unknown[]} A
 * @param {(...args: A) => void} fn
 * @param {number} waitMs
 * @returns {((...args: A) => void) & { cancel: () => void }}
 */
export function debounce(fn, waitMs) {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;

  /** @param {A} args */
  const debounced = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      fn(...args);
    }, waitMs);
  };

  debounced.cancel = () => {
    clearTimeout(timer);
  };

  return debounced;
}
