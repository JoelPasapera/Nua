// @ts-check

/**
 * @file Trozos de dirección escritos por terceros.
 * Responsabilidad única: decodificar un segmento de URL sin lanzar excepciones.
 *
 * `decodeURIComponent` lanza URIError con secuencias mal formadas ("%E0%A4%A",
 * "%zz", un "%" suelto). Esas direcciones llegan de enlaces mal copiados o
 * cortados por una app de mensajería: no deben tumbar ni la tienda (enrutador)
 * ni el servidor (páginas /p/ y /c/). Función pura: la usan los dos.
 */

/**
 * @param {string} value  Segmento tal como viene en la dirección.
 * @returns {string | null}  El texto decodificado, o null si está mal formado.
 */
export function decodeUriPart(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}
