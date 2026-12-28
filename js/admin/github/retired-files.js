// @ts-check

/**
 * @file Archivos del programa que ya no existen.
 * Responsabilidad única: nombrar los archivos de versiones anteriores que una
 * actualización deja sueltos en el repositorio, para retirarlos al publicar.
 *
 * Quien actualiza la tienda descomprime la versión nueva encima de su carpeta.
 * Eso sustituye y añade archivos, pero no borra los que la versión nueva ya no
 * trae: se quedan en el repositorio sin que nada los use. No estorban a la
 * tienda, pero sí a la comprobación automática (.github/workflows), que revisa
 * los tipos y pasa las pruebas de todo lo que encuentra y falla por ellos.
 *
 * El panel los retira en la siguiente publicación, en el mismo commit. Siguen
 * en el historial de GitHub, como cualquier archivo borrado.
 *
 * Regla: un nombre de esta lista no se vuelve a usar para un archivo nuevo
 * (lo comprueba tests/github.test.js). Si hiciera falta, se saca antes de aquí.
 */

/** Rutas, desde la raíz del repositorio, de los archivos retirados. */
export const RETIRED_FILES = Object.freeze([
  "css/components/checkout.css",
  "css/components/orders.css",
  "js/domain/checkout.js",
  "js/domain/delivery.js",
  "js/domain/pricing.js",
  "js/domain/recommendations.js",
  "js/ui/checkout-dialog.js",
  "js/ui/orders-dialog.js",
  "server/complaints/admin-auth.js",
  "tests/share.test.js",
]);

/**
 * Los archivos retirados que todavía están en el repositorio.
 * @param {ReadonlyMap<string, string>} remoteFiles  Ruta → sha de todo el repositorio.
 * @returns {string[]}  En el orden de la lista; vacía si el repositorio ya está limpio.
 */
export function retiredFilesIn(remoteFiles) {
  return RETIRED_FILES.filter((path) => remoteFiles.has(path));
}
