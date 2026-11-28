// @ts-check

/**
 * @file Sugerencias para completar el pedido.
 * Responsabilidad única: elegir productos que ayuden a alcanzar el envío gratis.
 * Función pura, sin DOM.
 *
 * Criterio, en este orden:
 *   1. Descarta lo agotado, lo que ya está en el carrito y lo que exige elegir
 *      talla o color (no se puede añadir con un clic sin preguntar).
 *   2. Prefiere los productos que por sí solos cubren lo que falta, del más
 *      barato al más caro (el empujón mínimo).
 *   3. Si ninguno lo cubre, los más caros por debajo (acercan más).
 *   4. A igualdad, gana el que comparte departamento con el carrito.
 */

/** @typedef {import("../types.js").Product} Product */

/**
 * @typedef {Object} SuggestionInput
 * @property {readonly Product[]} products
 * @property {ReadonlySet<string>} cartProductIds
 * @property {number} remaining                       Céntimos que faltan.
 * @property {ReadonlySet<string>} cartDepartments
 * @property {(categoryId: string) => string | null} departmentOf
 * @property {number} limit
 */

/**
 * @param {SuggestionInput} input
 * @returns {Product[]}
 */
export function suggestForFreeShipping(input) {
  const { products, cartProductIds, remaining, cartDepartments, departmentOf, limit } = input;

  if (remaining <= 0 || limit <= 0) {
    return [];
  }

  const candidates = products.filter((product) =>
    product.stock > 0 && product.variants.length === 1 && !cartProductIds.has(product.id),
  );

  /** @param {Product} product */
  const sharesDepartment = (product) => cartDepartments.has(departmentOf(product.category) ?? "");

  /**
   * Ordena: mismo departamento primero; luego por el criterio de precio.
   * @param {(a: Product, b: Product) => number} byPrice
   * @returns {(a: Product, b: Product) => number}
   */
  const withAffinity = (byPrice) => (a, b) => {
    const affinity = Number(sharesDepartment(b)) - Number(sharesDepartment(a));
    return affinity !== 0 ? affinity : byPrice(a, b);
  };

  const covering = candidates
    .filter((product) => product.price >= remaining)
    .sort(withAffinity((a, b) => a.price - b.price));

  const approaching = candidates
    .filter((product) => product.price < remaining)
    .sort(withAffinity((a, b) => b.price - a.price));

  return [...covering, ...approaching].slice(0, limit);
}
