// @ts-check

/**
 * @file Qué se puede pedir.
 * Responsabilidad única: decidir si un producto, o una de sus variantes, está
 * disponible. El stock es del producto entero; además, el dueño puede marcar
 * agotada una variante concreta (un tipo que se le terminó) sin tocar el resto.
 *
 * La tienda, el buscador, «Mi lista» y el servidor preguntan aquí, para que
 * «agotado» signifique lo mismo en todas partes.
 */

/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("../types.js").ProductVariant} ProductVariant */

/**
 * true si de este producto no se puede pedir nada: no le queda stock, o todas
 * sus variantes están marcadas como agotadas.
 * @param {Product} product
 * @returns {boolean}
 */
export function isSoldOut(product) {
  if (product.stock <= 0) {
    return true;
  }
  return product.variants.every((variant) => variant.soldOut === true);
}

/**
 * true si esta variante se puede pedir ahora.
 * @param {Product} product
 * @param {ProductVariant} variant
 * @returns {boolean}
 */
export function isVariantAvailable(product, variant) {
  return product.stock > 0 && variant.soldOut !== true;
}
