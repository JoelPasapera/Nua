// @ts-check

/**
 * @file Cambios de precio en bloque.
 * Responsabilidad única: calcular, sin aplicarlos, los cambios de precio de
 * varios productos a la vez (subir o bajar, poner en oferta, quitar ofertas),
 * con redondeo comercial. Funciones puras: se prueban en Node.
 *
 * Todo en céntimos enteros, como el resto de la tienda.
 */

/** @typedef {import("../../types.js").Product} Product */
/** @typedef {import("../../types.js").Category} Category */

/**
 * Redondeo del precio resultante:
 *  - "none":  al céntimo.
 *  - "ten":   a 10 céntimos (12.34 → 12.30).
 *  - "ninety": termina en .90, el precio «psicológico» habitual (12.34 → 12.90; 12.95 → 12.90).
 * @typedef {"none" | "ten" | "ninety"} Rounding
 */

/**
 * @typedef {{ kind: "adjust", mode: "percent" | "amount", value: number, rounding: Rounding }
 *   | { kind: "sale", percent: number, endsAt: string | null, rounding: Rounding }
 *   | { kind: "endSale" }} BulkAction
 *   adjust: value en % (10 = +10 %, −5 = −5 %) o en céntimos (+100 = +S/ 1).
 *   sale: descuento en % sobre el precio normal; endsAt "AAAA-MM-DD" o sin fecha.
 */

/**
 * @typedef {Object} PriceState
 * @property {number} price
 * @property {number} [compareAt]
 * @property {string} [saleEndsAt]
 */

/**
 * @typedef {Object} PriceChange
 * @property {string} id
 * @property {string} name
 * @property {PriceState} before
 * @property {PriceState} after
 */

/** Precio mínimo que se acepta tras un cambio: S/ 0.10. */
const MIN_PRICE = 10;

/**
 * @param {number} cents
 * @param {Rounding} rounding
 * @param {"nearest" | "down"} [direction]  En ofertas se redondea hacia abajo: el descuento
 *   real nunca queda por debajo del anunciado («20 %» no puede terminar siendo 18 %).
 * @returns {number}
 */
export function roundPrice(cents, rounding, direction = "nearest") {
  const whole = Math.round(cents);
  if (rounding === "ten") {
    const step = direction === "down" ? Math.floor(whole / 10) : Math.round(whole / 10);
    return Math.max(MIN_PRICE, step * 10);
  }
  if (rounding === "ninety") {
    // Los .90 vecinos: 12.34 → 11.90 (abajo) y 12.90 (arriba).
    const below = Math.floor((whole - 90) / 100) * 100 + 90;
    const above = below + 100;
    const chosen = direction === "down" || whole - below <= above - whole ? below : above;
    return Math.max(90, chosen);
  }
  return Math.max(MIN_PRICE, direction === "down" ? Math.floor(cents) : whole);
}

/**
 * Precio normal de un producto: el tachado si está en oferta, o el actual.
 * @param {PriceState} state
 * @returns {number}
 */
export function regularPrice(state) {
  return state.compareAt !== undefined && state.compareAt > state.price ? state.compareAt : state.price;
}

/**
 * Nuevo estado de precio de un producto según la acción.
 * @param {PriceState} state
 * @param {BulkAction} action
 * @returns {PriceState}
 */
export function applyAction(state, action) {
  if (action.kind === "endSale") {
    return { price: regularPrice(state) };
  }

  if (action.kind === "sale") {
    const regular = regularPrice(state);
    const price = roundPrice(regular * (1 - action.percent / 100), action.rounding, "down");
    if (price >= regular) {
      // Un descuento tan pequeño que el redondeo lo anula: sin oferta.
      return { price: regular };
    }
    /** @type {PriceState} */
    const result = { price, compareAt: regular };
    if (action.endsAt !== null) {
      result.saleEndsAt = action.endsAt;
    }
    return result;
  }

  // Subir o bajar: se mueve el precio normal; si había oferta, se conserva el mismo % de descuento.
  const regular = regularPrice(state);
  const nextRegular = roundPrice(action.mode === "percent" ? regular * (1 + action.value / 100) : regular + action.value, action.rounding);
  if (state.compareAt === undefined || state.compareAt <= state.price) {
    return { price: nextRegular };
  }
  const ratio = state.price / state.compareAt;
  const nextPrice = roundPrice(nextRegular * ratio, action.rounding);
  /** @type {PriceState} */
  const result = nextPrice < nextRegular ? { price: nextPrice, compareAt: nextRegular } : { price: nextRegular };
  if (result.compareAt !== undefined && state.saleEndsAt !== undefined) {
    result.saleEndsAt = state.saleEndsAt;
  }
  return result;
}

/**
 * ¿Pertenece el producto a la categoría elegida? "" = todas; un departamento incluye sus subcategorías.
 * @param {Product} product
 * @param {string} categoryId
 * @param {readonly Category[]} categories
 * @returns {boolean}
 */
export function inScope(product, categoryId, categories) {
  if (categoryId === "") {
    return true;
  }
  if (product.category === categoryId) {
    return true;
  }
  const own = categories.find((category) => category.id === product.category);
  return own?.parent === categoryId;
}

/**
 * @param {PriceState} a
 * @param {PriceState} b
 * @returns {boolean}
 */
function samePrice(a, b) {
  return a.price === b.price && a.compareAt === b.compareAt && a.saleEndsAt === b.saleEndsAt;
}

/**
 * Lista de cambios para revisar antes de aplicarlos. Los productos que no
 * cambian no aparecen.
 * @param {readonly Product[]} products
 * @param {readonly Category[]} categories
 * @param {{ categoryId: string, onlyInStock: boolean }} scope
 * @param {BulkAction} action
 * @returns {PriceChange[]}
 */
export function planBulk(products, categories, scope, action) {
  /** @type {PriceChange[]} */
  const changes = [];
  for (const product of products) {
    if (!inScope(product, scope.categoryId, categories) || (scope.onlyInStock && product.stock <= 0) || product.price <= 0) {
      continue;
    }
    /** @type {PriceState} */
    const before = { price: product.price };
    if (product.compareAt !== undefined) {
      before.compareAt = product.compareAt;
    }
    if (product.saleEndsAt !== undefined) {
      before.saleEndsAt = product.saleEndsAt;
    }
    const after = applyAction(before, action);
    if (!samePrice(before, after)) {
      changes.push({ id: product.id, name: product.name, before, after });
    }
  }
  return changes;
}

/**
 * Aplica una lista de cambios a los productos (devuelve una lista nueva).
 * @param {readonly Product[]} products
 * @param {readonly PriceChange[]} changes
 * @returns {Product[]}
 */
export function applyChanges(products, changes) {
  const byId = new Map(changes.map((change) => [change.id, change.after]));
  return products.map((product) => {
    const after = byId.get(product.id);
    if (after === undefined) {
      return product;
    }
    const next = { ...product, price: after.price };
    delete next.compareAt;
    delete next.saleEndsAt;
    if (after.compareAt !== undefined) {
      next.compareAt = after.compareAt;
    }
    if (after.saleEndsAt !== undefined) {
      next.saleEndsAt = after.saleEndsAt;
    }
    return next;
  });
}
