// @ts-check

/**
 * @file Persistencia local tolerante a fallos.
 * Responsabilidad única: leer y escribir JSON en localStorage bajo un espacio de
 * nombres versionado, sin lanzar nunca excepciones hacia la interfaz.
 *
 * localStorage puede no existir o lanzar (modo privado, cuota llena, iframe con
 * restricciones); en ese caso la tienda sigue funcionando, solo que sin recordar.
 */

const NAMESPACE = "nua:v1:";

/**
 * Lee un valor. Si no existe, no se puede leer o el validador lo rechaza,
 * devuelve `fallback`.
 * @template T
 * @param {string} key
 * @param {T} fallback
 * @param {(value: unknown) => value is T} [isValid]  Guardia de tipo opcional.
 * @returns {T}
 */
export function readStored(key, fallback, isValid) {
  try {
    const raw = localStorage.getItem(NAMESPACE + key);
    if (raw === null) {
      return fallback;
    }

    /** @type {unknown} */
    const parsed = JSON.parse(raw);

    if (isValid !== undefined && !isValid(parsed)) {
      return fallback;
    }

    return /** @type {T} */ (parsed);
  } catch {
    return fallback;
  }
}

/**
 * Escribe un valor. Devuelve false si no se pudo guardar.
 * @param {string} key
 * @param {unknown} value
 * @returns {boolean}
 */
export function writeStored(key, value) {
  try {
    localStorage.setItem(NAMESPACE + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
