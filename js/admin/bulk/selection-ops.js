// @ts-check

/**
 * @file Cambios en bloque sobre los productos seleccionados.
 * Responsabilidad única: dada la lista de productos y los que están marcados,
 * calcular la lista que queda al eliminarlos, moverlos de categoría o
 * agotarlos, y qué productos abarca un tramo de la lista. Funciones puras: se
 * prueban en Node. Cuáles son «de ejemplo» lo sabe js/domain/sample-catalog.js.
 *
 * Ninguna modifica lo que recibe: devuelven una lista nueva, y el panel guarda
 * la anterior para poder deshacer.
 */

/** @typedef {import("../../types.js").Product} Product */

/**
 * Los ids que hay entre dos productos de la lista visible, ambos incluidos
 * (para marcar un tramo con Mayús + clic). Vale en los dos sentidos.
 * @param {readonly string[]} visibleIds  Ids en el orden en que se ven.
 * @param {string} fromId
 * @param {string} toId
 * @returns {string[]}  Solo `toId` si alguno de los dos no está a la vista.
 */
export function idsBetween(visibleIds, fromId, toId) {
  const from = visibleIds.indexOf(fromId);
  const to = visibleIds.indexOf(toId);
  if (from === -1 || to === -1) {
    return [toId];
  }
  return visibleIds.slice(Math.min(from, to), Math.max(from, to) + 1);
}

/**
 * La lista sin los productos marcados.
 * @param {readonly Product[]} products
 * @param {ReadonlySet<string>} ids
 * @returns {Product[]}
 */
export function withoutProducts(products, ids) {
  return products.filter((product) => !ids.has(product.id));
}

/**
 * La lista con los productos marcados en otra categoría. Los que ya estaban
 * en ella no cambian (siguen siendo el mismo objeto).
 * @param {readonly Product[]} products
 * @param {ReadonlySet<string>} ids
 * @param {string} categoryId
 * @returns {Product[]}
 */
export function movedToCategory(products, ids, categoryId) {
  return products.map((product) => {
    const moves = ids.has(product.id) && product.category !== categoryId;
    return moves ? { ...product, category: categoryId } : product;
  });
}

/**
 * La lista con los productos marcados agotados (0 unidades).
 * @param {readonly Product[]} products
 * @param {ReadonlySet<string>} ids
 * @returns {Product[]}
 */
export function soldOut(products, ids) {
  return products.map((product) => {
    const changes = ids.has(product.id) && product.stock !== 0;
    return changes ? { ...product, stock: 0 } : product;
  });
}

/**
 * Cuántos productos cambian entre dos listas del mismo largo y orden.
 * @param {readonly Product[]} before
 * @param {readonly Product[]} after
 * @returns {number}
 */
export function changedCount(before, after) {
  let changed = 0;
  before.forEach((product, index) => {
    if (product !== after[index]) {
      changed += 1;
    }
  });
  return changed;
}
