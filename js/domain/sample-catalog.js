// @ts-check

/**
 * @file Productos de ejemplo.
 * Responsabilidad única: reconocer los productos de muestra con los que viene
 * la tienda, por los nombres de sus fotos.
 *
 * Lo usan el panel (para marcarlos de una vez y avisar de que siguen ahí) y la
 * tienda (para decir, mientras quede alguno, que sus fotos son de ejemplo).
 * Funciones puras: se prueban en Node.
 */

/** @typedef {import("../types.js").Product} Product */

/**
 * Nombres de archivo de las fotos de muestra con las que viene la tienda (los
 * renders del catálogo de ejemplo): «grupo.webp», «lavanda.webp»… Las fotos
 * que sube el panel llevan un nombre al azar que empieza por una cifra
 * («3c546q.fondo.webp»), así que no se confunden con estas.
 */
const SAMPLE_PHOTO_NAMES = new Set([
  // Tomas.
  "unica",
  "grupo",
  "detalle",
  "alterno",
  // Aromas.
  "lavanda",
  "aloe",
  "rosa",
  "coco",
  "menta",
  "avena",
  "citricos",
  "carbon",
  "salvia",
  "argan",
  "aguacate",
  "neutro",
  "sport",
  "karite",
  "madera",
  // Colores.
  "azul",
  "verde",
  "blanco",
  "plata",
  "dorado",
  "negro",
  "gris",
  "arena",
  "lila",
]);

/**
 * Nombre de una foto sin carpeta, sin extensión y sin la marca de fondo
 * propio: "assets/productos/x/lavanda.webp" → "lavanda".
 * @param {string} path
 * @returns {string}
 */
function photoName(path) {
  const file = path.slice(path.lastIndexOf("/") + 1);
  const dot = file.indexOf(".");
  return dot === -1 ? file : file.slice(0, dot);
}

/**
 * ¿Es una de las fotos de muestra con las que viene la tienda?
 * @param {string} path  Ruta de la foto.
 * @returns {boolean}
 */
export function isSamplePhoto(path) {
  return SAMPLE_PHOTO_NAMES.has(photoName(path));
}

/**
 * ¿Es uno de los productos de ejemplo con los que viene la tienda?
 *
 * Lo es mientras todas sus fotos sean las de muestra. En cuanto el dueño le
 * sube una foto propia deja de contar como ejemplo, aunque conserve el nombre:
 * ya es un producto suyo.
 * @param {Product} product
 * @returns {boolean}
 */
export function isSampleProduct(product) {
  if (product.images.length === 0) {
    return false;
  }
  return product.images.every(isSamplePhoto);
}

/**
 * Ids de los productos de ejemplo.
 * @param {readonly Product[]} products
 * @returns {string[]}
 */
export function sampleProductIds(products) {
  return products.filter(isSampleProduct).map((product) => product.id);
}
