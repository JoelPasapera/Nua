// @ts-check

/**
 * @file Sugerencias para completar el pedido.
 * Responsabilidad única: elegir productos que ayuden a alcanzar el envío gratis.
 * Función pura, sin DOM.
 *
 * Criterio, en este orden:
 *   1. Descarta lo agotado, lo que ya está en el carrito y lo que exige elegir
 *      talla (no se puede añadir con un clic sin preguntar). Un aroma o un
 *      color sí: se añade la primera variante.
 *   2. Primero, el producto más barato que por sí solo cubre lo que falta.
 *   3. Después, los más caros por debajo de lo que falta (acercan más).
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
    product.stock > 0 && product.variantName !== "Talla" && !cartProductIds.has(product.id),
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

  // Un solo producto que cubre (el empujón mínimo) y luego opciones más baratas
  // que acercan; así no se sugieren solo artículos caros.
  const [bestCovering, ...otherCovering] = covering;
  const ordered = bestCovering === undefined
    ? [...approaching]
    : [bestCovering, ...approaching, ...otherCovering];
  return ordered.slice(0, limit);
}
