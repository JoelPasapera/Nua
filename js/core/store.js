// @ts-check

/**
 * @file Almacén de estado observable, escrito desde cero.
 * Responsabilidad única: guardar un estado inmutable y avisar a quien se suscriba
 * cuando la parte que le interesa cambia.
 */

/**
 * @template S
 * @callback Listener
 * @param {S} next
 * @param {S} previous
 * @returns {void}
 */

/**
 * @template S
 * @typedef {Object} Store
 * @property {() => S} getState
 * @property {(updater: (state: S) => S) => void} update
 *   Aplica una función pura al estado. Si devuelve el mismo objeto, no notifica.
 * @property {(listener: Listener<S>) => () => void} subscribe
 *   Escucha todos los cambios. Devuelve la función para cancelar.
 * @property {<T>(selector: (state: S) => T, onChange: (value: T, previous: T | undefined) => void, options?: SelectOptions) => () => void} select
 *   Escucha solo cuando cambia lo que devuelve `selector`.
 */

/**
 * @typedef {Object} SelectOptions
 * @property {boolean} [immediate=true]  Llama a onChange al suscribirse.
 * @property {boolean} [shallow=false]   Compara objetos y arrays por su primer nivel.
 */

/**
 * Compara dos valores por su primer nivel (arrays elemento a elemento,
 * objetos propiedad a propiedad). Suficiente para selectores que derivan datos.
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
export function shallowEqual(a, b) {
  if (Object.is(a, b)) {
    return true;
  }

  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
    return false;
  }

  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) {
      return false;
    }
    for (let i = 0; i < a.length; i += 1) {
      if (!Object.is(a[i], b[i])) {
        return false;
      }
    }
    return true;
  }

  const recordA = /** @type {Record<string, unknown>} */ (a);
  const recordB = /** @type {Record<string, unknown>} */ (b);
  const keysA = Object.keys(recordA);

  if (keysA.length !== Object.keys(recordB).length) {
    return false;
  }

  for (const key of keysA) {
    if (!Object.is(recordA[key], recordB[key])) {
      return false;
    }
  }

  return true;
}

/**
 * Crea un almacén.
 * @template S
 * @param {S} initialState
 * @returns {Store<S>}
 */
export function createStore(initialState) {
  let state = initialState;

  /** @type {Set<Listener<S>>} */
  const listeners = new Set();

  /** @returns {S} */
  function getState() {
    return state;
  }

  /** @param {(state: S) => S} updater */
  function update(updater) {
    const next = updater(state);

    if (next === state) {
      return;
    }

    const previous = state;
    state = next;

    // Copia del conjunto: un listener puede cancelarse a sí mismo durante el recorrido.
    for (const listener of [...listeners]) {
      listener(state, previous);
    }
  }

  /**
   * @param {Listener<S>} listener
   * @returns {() => void}
   */
  function subscribe(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  /**
   * @template T
   * @param {(state: S) => T} selector
   * @param {(value: T, previous: T | undefined) => void} onChange
   * @param {SelectOptions} [options]
   * @returns {() => void}
   */
  function select(selector, onChange, options = {}) {
    const immediate = options.immediate ?? true;
    const isEqual = options.shallow === true ? shallowEqual : Object.is;

    let current = selector(state);

    if (immediate) {
      onChange(current, undefined);
    }

    return subscribe((nextState) => {
      const nextValue = selector(nextState);
      if (isEqual(nextValue, current)) {
        return;
      }
      const previous = current;
      current = nextValue;
      onChange(nextValue, previous);
    });
  }

  return { getState, update, subscribe, select };
}
