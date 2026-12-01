// @ts-check

/**
 * @file Memoria de los avisos ya vistos.
 * Responsabilidad única: recordar en este navegador qué avisos de la revisión
 * se mostraron ya al publicar, para no interrumpir cada vez con los mismos.
 *
 * Solo se guardan las firmas de los avisos (catalog-review.js), nada del
 * catálogo. Si el navegador no deja guardar, la revisión funciona igual: solo
 * que vuelve a preguntar.
 */

/** Clave de localStorage. */
const STORAGE_KEY = "nua:admin:review-seen";

/** Tope de firmas guardadas: un catálogo enorme no debe llenar el almacenamiento. */
const MAX_REMEMBERED = 3000;

/**
 * Firmas de los avisos que ya se vieron.
 * @returns {Set<string>}
 */
export function readSeenNotes() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(stored)) {
      return new Set();
    }
    return new Set(stored.filter((item) => typeof item === "string"));
  } catch {
    // Almacenamiento bloqueado o contenido dañado: como si no se hubiera visto nada.
    return new Set();
  }
}

/**
 * Deja anotados como vistos los avisos de ahora.
 *
 * Se guardan solo los actuales: un aviso que se arregló y vuelve a aparecer
 * más adelante (otra vez sin descripción, por ejemplo) se muestra de nuevo.
 * @param {Iterable<string>} signatures  Firmas de todos los avisos que hay ahora.
 * @returns {void}
 */
export function rememberNotes(signatures) {
  const list = [...new Set(signatures)].slice(0, MAX_REMEMBERED);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Sin almacenamiento no hay memoria; no es un error que haya que mostrar.
  }
}
