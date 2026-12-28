// @ts-check

/**
 * @file Operaciones del carrito.
 * Responsabilidad única: transformar la lista de líneas del carrito.
 * Funciones puras que devuelven siempre un array nuevo (estado inmutable).
 *
 * El máximo de unidades por línea lo fija la tienda en sus datos
 * (limits.maxPerLine): cada función que lo necesita lo recibe como argumento,
 * así no hay ningún número escondido y el servidor puede aplicar el mismo.
 */

import { isSoldOut, isVariantAvailable } from "./availability.js";
import { priceInOrder, unitsAtBasePrice } from "./line-price.js";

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
 * @param {number} maxPerLine  Máximo de unidades por línea que fija la tienda.
 * @returns {number}
 */
export function maxQtyFor(product, maxPerLine) {
  if (isSoldOut(product)) {
    return 0;
  }
  return Math.max(0, Math.min(product.stock, maxPerLine));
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
 * @param {number} maxPerLine  Máximo de unidades por línea que fija la tienda.
 * @returns {number}
 */
export function maxQtyForLine(lines, product, variantId, maxPerLine) {
  // Una variante marcada como agotada no admite ninguna unidad, quede el stock que quede.
  const variant = product.variants.find((item) => item.id === variantId);
  if (variant !== undefined && !isVariantAvailable(product, variant)) {
    return 0;
  }
  const inOtherVariants = unitsOfProduct(lines, product.id, lineKey(product.id, variantId));
  return Math.max(0, Math.min(maxPerLine, product.stock - inOtherVariants));
}

/**
 * Unidades de una línea concreta que ya hay en la lista (0 si no está).
 * @param {readonly CartLine[]} lines
 * @param {string} productId
 * @param {string} variantId
 * @returns {number}
 */
export function unitsInLine(lines, productId, variantId) {
  const key = lineKey(productId, variantId);
  const line = lines.find((item) => lineKey(item.productId, item.variantId) === key);
  return line === undefined ? 0 : line.qty;
}

/**
 * Cuántas unidades admite cada variante en la ficha, donde se marcan las
 * cantidades de varios tipos a la vez antes de añadirlas a la lista.
 *
 * Cada variante tiene dos límites: el máximo por línea (descontando lo que ya
 * hay de ella en la lista) y el stock del producto, que es uno solo para todas:
 * lo que se marca en un tipo deja de estar disponible para los demás.
 *
 * @param {readonly CartLine[]} lines  La lista actual.
 * @param {Product} product
 * @param {ReadonlyMap<string, number>} picks  Unidades marcadas por variante (la que no está vale 0).
 * @param {number} maxPerLine  Máximo de unidades por línea que fija la tienda.
 * @returns {Map<string, number>} Tope de cada variante, contando lo que ella misma ya tiene marcado.
 */
export function roomForPicks(lines, product, picks, maxPerLine) {
  let pickedInAll = 0;
  for (const qty of picks.values()) {
    pickedInAll += qty;
  }
  const stockLeft = product.stock - unitsOfProduct(lines, product.id);

  /** @type {Map<string, number>} */
  const room = new Map();
  for (const variant of product.variants) {
    if (!isVariantAvailable(product, variant)) {
      room.set(variant.id, 0);
      continue;
    }
    const pickedInOthers = pickedInAll - (picks.get(variant.id) ?? 0);
    const byLine = maxPerLine - unitsInLine(lines, product.id, variant.id);
    const byStock = stockLeft - pickedInOthers;
    room.set(variant.id, Math.max(0, Math.min(byLine, byStock)));
  }
  return room;
}

/**
 * Añade a la lista lo marcado en la ficha, variante por variante y en el orden
 * del producto. Cada una respeta sus límites, como en `addToCart`.
 * @param {readonly CartLine[]} lines
 * @param {Product} product
 * @param {ReadonlyMap<string, number>} picks  Unidades por variante; las de 0 se ignoran.
 * @param {number} maxPerLine  Máximo de unidades por línea que fija la tienda.
 * @returns {CartLine[]}
 */
export function addPicksToCart(lines, product, picks, maxPerLine) {
  let next = [...lines];
  for (const variant of product.variants) {
    const qty = picks.get(variant.id) ?? 0;
    if (qty > 0) {
      next = addToCart(next, product, variant.id, qty, maxPerLine);
    }
  }
  return next;
}

/**
 * Añade unidades; si la línea ya existe, suma. Respeta el máximo de la línea
 * y nunca reduce lo que ya había.
 * @param {readonly CartLine[]} lines
 * @param {Product} product
 * @param {string} variantId
 * @param {number} qty
 * @param {number} maxPerLine  Máximo de unidades por línea que fija la tienda.
 * @returns {CartLine[]}
 */
export function addToCart(lines, product, variantId, qty, maxPerLine) {
  const max = maxQtyForLine(lines, product, variantId, maxPerLine);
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
 *   - quita los productos que ya no existen o están agotados, y las variantes agotadas;
 *   - una variante que ya no existe pasa a la primera del producto;
 *   - une las líneas repetidas (mismo producto y variante);
 *   - recorta las cantidades al stock del producto (entre todas sus variantes)
 *     y al máximo por línea.
 * Se usa al cargar la lista guardada y al deshacer un borrado, que podría
 * devolver una línea que mientras tanto se volvió a añadir.
 * @param {readonly CartLine[]} lines
 * @param {CatalogRepository} repository
 * @param {number} maxPerLine  Máximo de unidades por línea que fija la tienda.
 * @returns {CartLine[]}
 */
export function normalizeCart(lines, repository, maxPerLine) {
  /** @type {CartLine[]} */
  const clean = [];
  /** Posición en `clean` de cada línea ya vista. */
  /** @type {Map<string, number>} */
  const indexByKey = new Map();
  /** @type {Map<string, number>} */
  const unitsByProduct = new Map();

  for (const line of lines) {
    const product = repository.byId.get(line.productId);
    if (product === undefined || isSoldOut(product)) {
      continue;
    }
    const variant = repository.variantOf(product, line.variantId);
    if (!isVariantAvailable(product, variant)) {
      continue;
    }
    const key = lineKey(product.id, variant.id);
    const existingIndex = indexByKey.get(key);
    const alreadyInLine = existingIndex === undefined ? 0 : clean[existingIndex].qty;
    const usedByProduct = unitsByProduct.get(product.id) ?? 0;

    const room = Math.min(product.stock - usedByProduct, maxPerLine - alreadyInLine);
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
  // El precio por mayor depende de las unidades de todo el producto, así que
  // primero se agrupa lo pedido de cada uno y después se pone precio a cada línea.
  /** @type {Map<string, Array<{ variantId: string, qty: number }>>} */
  const picksByProduct = new Map();
  for (const line of lines) {
    const product = repository.byId.get(line.productId);
    if (product === undefined) {
      continue;
    }
    const picks = picksByProduct.get(product.id) ?? [];
    picks.push({ variantId: repository.variantOf(product, line.variantId).id, qty: line.qty });
    picksByProduct.set(product.id, picks);
  }

  /** @type {ResolvedCartLine[]} */
  const resolved = [];

  for (const line of lines) {
    const product = repository.byId.get(line.productId);
    if (product === undefined) {
      continue;
    }
    const variant = repository.variantOf(product, line.variantId);
    const unitsForWholesale = unitsAtBasePrice(product, picksByProduct.get(product.id) ?? []);
    const price = priceInOrder(product, variant, unitsForWholesale);
    resolved.push({
      key: lineKey(product.id, variant.id),
      product,
      variant,
      qty: line.qty,
      unitPrice: price,
      lineTotal: price * line.qty,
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
