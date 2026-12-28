// @ts-check

/**
 * @file Cambios de precio en bloque.
 * Responsabilidad única: calcular, sin aplicarlos, los cambios de precio de
 * varios productos a la vez (subir o bajar, poner en oferta, quitar ofertas),
 * con redondeo comercial. Funciones puras: se prueban en Node.
 *
 * Todo en céntimos enteros, como el resto de la tienda.
 */

import { isSoldOut } from "../../domain/availability.js";
import { readWholesale } from "../../domain/line-price.js";

/** @typedef {import("../../types.js").Product} Product */
/** @typedef {import("../../types.js").Category} Category */
/** @typedef {import("../../types.js").PriceTier} PriceTier */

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
 * @property {Record<string, number>} [variantPrices]  Al subir o bajar: nuevo precio propio de cada variante que lo tiene.
 * @property {PriceTier[]} [wholesale]                 Al subir o bajar: nuevo precio por mayor.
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
 * Mueve un importe suelto (el precio propio de una variante, un escalón del
 * precio por mayor) lo mismo que el precio del producto.
 * @param {number} cents
 * @param {Extract<BulkAction, { kind: "adjust" }>} action
 * @returns {number}
 */
function adjustAmount(cents, action) {
  const moved = action.mode === "percent" ? cents * (1 + action.value / 100) : cents + action.value;
  return roundPrice(moved, action.rounding);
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
    if (!inScope(product, scope.categoryId, categories) || (scope.onlyInStock && isSoldOut(product)) || product.price <= 0) {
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
    /** @type {PriceChange} */
    const change = { id: product.id, name: product.name, before, after };
    let extrasChanged = false;

    // Subir o bajar mueve todos los precios del producto: también los precios propios de
    // sus variantes y su precio por mayor. Las ofertas solo tocan el precio del producto.
    if (action.kind === "adjust") {
      /** @type {Record<string, number>} */
      const variantPrices = {};
      for (const variant of product.variants) {
        if (variant.price !== undefined) {
          variantPrices[variant.id] = adjustAmount(variant.price, action);
          extrasChanged = extrasChanged || variantPrices[variant.id] !== variant.price;
        }
      }
      if (Object.keys(variantPrices).length > 0) {
        change.variantPrices = variantPrices;
      }

      if (product.wholesale !== undefined) {
        const moved = product.wholesale.map((tier) => ({ minQty: tier.minQty, price: adjustAmount(tier.price, action) }));
        // Tras el redondeo, un escalón puede dejar de rebajar: ese no se conserva.
        change.wholesale = readWholesale(moved, regularPrice(after));
        extrasChanged = extrasChanged || JSON.stringify(change.wholesale) !== JSON.stringify(product.wholesale);
      }
    }

    if (!samePrice(before, after) || extrasChanged) {
      changes.push(change);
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
  const byId = new Map(changes.map((change) => [change.id, change]));
  return products.map((product) => {
    const change = byId.get(product.id);
    if (change === undefined) {
      return product;
    }
    const after = change.after;
    const next = { ...product, price: after.price };

    const { variantPrices } = change;
    if (variantPrices !== undefined) {
      next.variants = product.variants.map((variant) => {
        const moved = variantPrices[variant.id];
        return moved === undefined ? variant : { ...variant, price: moved };
      });
    }
    if (change.wholesale !== undefined) {
      if (change.wholesale.length > 0) {
        next.wholesale = change.wholesale;
      } else {
        delete next.wholesale;
      }
    }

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
