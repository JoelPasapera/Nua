// @ts-check

/**
 * @file Líneas de un pedido registrado.
 * Responsabilidad única: leer las líneas de un pedido tal como las guarda el
 * servidor ("p001:lavanda", 2 unidades) y sumarlas por producto.
 *
 * El stock y la popularidad son del producto, no de cada aroma o color: dos
 * variantes del mismo producto cuentan juntas. Funciones puras.
 */

/**
 * Id del producto de una línea: "p001:lavanda" → "p001".
 * @param {string} lineId
 * @returns {string}
 */
export function productIdOf(lineId) {
  const separator = lineId.indexOf(":");
  return separator === -1 ? lineId : lineId.slice(0, separator);
}

/**
 * Unidades pedidas de cada producto, en el orden en que aparecen.
 * @param {ReadonlyArray<{ id: string, quantity: number }>} items  id: "p001:lavanda".
 * @returns {Map<string, number>}
 */
export function unitsByProduct(items) {
  /** @type {Map<string, number>} */
  const units = new Map();
  for (const item of items) {
    const productId = productIdOf(item.id);
    units.set(productId, (units.get(productId) ?? 0) + item.quantity);
  }
  return units;
}
