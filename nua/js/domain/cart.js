// @ts-check

/**
 * @file Operaciones del carrito.
 * Responsabilidad única: transformar la lista de líneas del carrito.
 * Funciones puras que devuelven siempre un array nuevo (estado inmutable).
 */

import { MAX_QTY_PER_LINE } from "../data/commerce-rules.js";

/** @typedef {import("../types.js").CartLine} CartLine */
/** @typedef {import("../types.js").ResolvedCartLine} ResolvedCartLine */
/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("./catalog-repository.js").CatalogRepository} CatalogRepository */

/**
 * Clave única de una línea: el mismo producto en otro color es otra línea.
 * @param {string} productId
 * @param {string} variantId
 * @returns {string}
 */
export function lineKey(productId, variantId) {
  return `${productId}::${variantId}`;
}

/**
 * Cantidad máxima que se puede tener de un producto en una línea.
 * @param {Product} product
 * @returns {number}
 */
export function maxQtyFor(product) {
  return Math.max(0, Math.min(product.stock, MAX_QTY_PER_LINE));
}

/**
 * Añade unidades; si la línea ya existe, suma. Respeta el máximo.
 * @param {readonly CartLine[]} lines
 * @param {Product} product
 * @param {string} variantId
 * @param {number} qty
 * @returns {CartLine[]}
 */
export function addToCart(lines, product, variantId, qty) {
  const max = maxQtyFor(product);
  const key = lineKey(product.id, variantId);
  const existing = lines.find((line) => lineKey(line.productId, line.variantId) === key);

  if (existing === undefined) {
    const safeQty = Math.min(Math.max(1, qty), max);
    if (safeQty <= 0) {
      return [...lines];
    }
    return [...lines, { productId: product.id, variantId, qty: safeQty }];
  }

  return lines.map((line) => {
    if (line !== existing) {
      return line;
    }
    return { ...line, qty: Math.min(line.qty + qty, max) };
  });
}

/**
 * Fija la cantidad de una línea. Con 0 o menos, la elimina.
 * @param {readonly CartLine[]} lines
 * @param {string} key
 * @param {number} qty
 * @param {number} max
 * @returns {CartLine[]}
 */
export function setLineQty(lines, key, qty, max) {
  if (qty <= 0) {
    return removeLine(lines, key);
  }

  return lines.map((line) => {
    if (lineKey(line.productId, line.variantId) !== key) {
      return line;
    }
    return { ...line, qty: Math.min(qty, max) };
  });
}

/**
 * @param {readonly CartLine[]} lines
 * @param {string} key
 * @returns {CartLine[]}
 */
export function removeLine(lines, key) {
  return lines.filter((line) => lineKey(line.productId, line.variantId) !== key);
}

/**
 * Une cada línea con su producto. Descarta líneas de productos que ya no
 * existen (por ejemplo, un carrito guardado antes de cambiar el catálogo).
 * @param {readonly CartLine[]} lines
 * @param {CatalogRepository} repository
 * @returns {ResolvedCartLine[]}
 */
export function resolveCart(lines, repository) {
  /** @type {ResolvedCartLine[]} */
  const resolved = [];

  for (const line of lines) {
    const product = repository.byId.get(line.productId);
    if (product === undefined) {
      continue;
    }
    const variant = repository.variantOf(product, line.variantId);
    resolved.push({
      key: lineKey(product.id, variant.id),
      product,
      variant,
      qty: line.qty,
      lineTotal: product.price * line.qty,
    });
  }

  return resolved;
}

/**
 * Total de unidades.
 * @param {readonly CartLine[]} lines
 * @returns {number}
 */
export function countItems(lines) {
  let total = 0;
  for (const line of lines) {
    total += line.qty;
  }
  return total;
}
