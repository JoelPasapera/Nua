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
 * Cantidad máxima de un producto en una línea, con la lista vacía.
 * @param {Product} product
 * @returns {number}
 */
export function maxQtyFor(product) {
  return Math.max(0, Math.min(product.stock, MAX_QTY_PER_LINE));
}

/**
 * Unidades de un producto que ya hay en la lista, sumando todas sus variantes.
 * @param {readonly CartLine[]} lines
 * @param {string} productId
 * @param {string} [exceptKey]  Línea que no se cuenta (la que se está cambiando).
 * @returns {number}
 */
export function unitsOfProduct(lines, productId, exceptKey = "") {
  let units = 0;
  for (const line of lines) {
    if (line.productId === productId && lineKey(line.productId, line.variantId) !== exceptKey) {
      units += line.qty;
    }
  }
  return units;
}

/**
 * Cantidad máxima que puede tener una línea concreta de la lista.
 *
 * El stock es del producto, no de cada variante: 5 unidades de un jabón son 5
 * entre todos sus aromas. Lo que ya ocupan las otras variantes se descuenta
 * (el servidor aplica la misma regla al cobrar, server/checkout.js).
 * @param {readonly CartLine[]} lines
 * @param {Product} product
 * @param {string} variantId
 * @returns {number}
 */
export function maxQtyForLine(lines, product, variantId) {
  const inOtherVariants = unitsOfProduct(lines, product.id, lineKey(product.id, variantId));
  return Math.max(0, Math.min(MAX_QTY_PER_LINE, product.stock - inOtherVariants));
}

/**
 * Añade unidades; si la línea ya existe, suma. Respeta el máximo de la línea
 * y nunca reduce lo que ya había.
 * @param {readonly CartLine[]} lines
 * @param {Product} product
 * @param {string} variantId
 * @param {number} qty
 * @returns {CartLine[]}
 */
export function addToCart(lines, product, variantId, qty) {
  const max = maxQtyForLine(lines, product, variantId);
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
    return { ...line, qty: Math.max(line.qty, Math.min(line.qty + qty, max)) };
  });
}

/**
 * Fija la cantidad de una línea, sin pasar del máximo. Si el resultado es 0 o
 * menos (se pidió 0, o ya no cabe ninguna unidad), la línea se elimina: una
 * lista nunca guarda líneas vacías.
 * @param {readonly CartLine[]} lines
 * @param {string} key
 * @param {number} qty
 * @param {number} max
 * @returns {CartLine[]}
 */
export function setLineQty(lines, key, qty, max) {
  const allowed = Math.min(qty, max);
  if (allowed <= 0) {
    return removeLine(lines, key);
  }

  return lines.map((line) => {
    if (lineKey(line.productId, line.variantId) !== key) {
      return line;
    }
    return { ...line, qty: allowed };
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
 * Deja una lista coherente con el catálogo actual:
 *   - quita los productos que ya no existen o están agotados;
 *   - una variante que ya no existe pasa a la primera del producto;
 *   - une las líneas repetidas (mismo producto y variante);
 *   - recorta las cantidades al stock del producto (entre todas sus variantes)
 *     y al máximo por línea.
 * Se usa al cargar la lista guardada y al deshacer un borrado, que podría
 * devolver una línea que mientras tanto se volvió a añadir.
 * @param {readonly CartLine[]} lines
 * @param {CatalogRepository} repository
 * @returns {CartLine[]}
 */
export function normalizeCart(lines, repository) {
  /** @type {CartLine[]} */
  const clean = [];
  /** Posición en `clean` de cada línea ya vista. */
  /** @type {Map<string, number>} */
  const indexByKey = new Map();
  /** @type {Map<string, number>} */
  const unitsByProduct = new Map();

  for (const line of lines) {
    const product = repository.byId.get(line.productId);
    if (product === undefined || product.stock <= 0) {
      continue;
    }
    const variant = repository.variantOf(product, line.variantId);
    const key = lineKey(product.id, variant.id);
    const existingIndex = indexByKey.get(key);
    const alreadyInLine = existingIndex === undefined ? 0 : clean[existingIndex].qty;
    const usedByProduct = unitsByProduct.get(product.id) ?? 0;

    const room = Math.min(product.stock - usedByProduct, MAX_QTY_PER_LINE - alreadyInLine);
    const qty = Math.min(line.qty, room);
    if (qty <= 0) {
      continue;
    }

    unitsByProduct.set(product.id, usedByProduct + qty);
    if (existingIndex === undefined) {
      indexByKey.set(key, clean.length);
      clean.push({ productId: product.id, variantId: variant.id, qty });
    } else {
      clean[existingIndex] = { ...clean[existingIndex], qty: alreadyInLine + qty };
    }
  }

  return clean;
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
