// @ts-check

/**
 * @file Lo que ya se contó en esta visita.
 * Responsabilidad única: recordar, mientras la pestaña siga abierta, qué cosas
 * de «una vez por visita» ya se contaron (la visita misma, que se añadió algo
 * a la lista, que se envió el pedido), para que recargar la página o volver
 * del pago no las cuente dos veces.
 *
 * Se guarda en sessionStorage: vive lo que vive la pestaña y no sale del
 * teléfono. Si el navegador no lo permite, se recuerda solo hasta la
 * siguiente recarga.
 */

const STORAGE_KEY = "nua:v2:visit";

/**
 * @typedef {Object} VisitMemory
 * @property {(flag: string) => boolean} firstTime
 *   true la primera vez que se pregunta por esa marca en esta visita; después, false.
 */

/**
 * Marcas guardadas.
 * @param {Pick<Storage, "getItem"> | null} storage
 * @returns {Set<string>}
 */
function readFlags(storage) {
  try {
    const raw = storage === null ? null : storage.getItem(STORAGE_KEY);
    /** @type {unknown} */
    const parsed = raw === null ? [] : JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : []);
  } catch {
    return new Set();
  }
}

/**
 * @param {Pick<Storage, "getItem" | "setItem"> | null} storage  sessionStorage, o null si no hay.
 * @returns {VisitMemory}
 */
export function createVisitMemory(storage) {
  const flags = readFlags(storage);

  return {
    firstTime(flag) {
      if (flags.has(flag)) {
        return false;
      }
      flags.add(flag);
      try {
        storage?.setItem(STORAGE_KEY, JSON.stringify([...flags]));
      } catch {
        // Almacenamiento lleno o bloqueado: vale con recordarlo en memoria.
      }
      return true;
    },
  };
}

/**
 * El sessionStorage del navegador, o null si está bloqueado (hay navegadores
 * que lanzan un error con solo nombrarlo).
 * @returns {Storage | null}
 */
export function browserSessionStorage() {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
