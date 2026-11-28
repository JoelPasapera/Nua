// @ts-check

/**
 * @file Selectores memorizados: datos derivados del estado.
 * Responsabilidad única: calcular el resultado del catálogo y el carrito resuelto
 * una sola vez por cambio, aunque varios módulos de la interfaz los pidan.
 *
 * La memoria compara las entradas por referencia: como el estado es inmutable,
 * "misma referencia" equivale a "mismo contenido".
 */

import { runQuery } from "../domain/catalog-query.js";
import { resolveCart } from "../domain/cart.js";
import { summarize } from "../domain/pricing.js";

/** @typedef {import("../types.js").AppState} AppState */
/** @typedef {import("../types.js").CatalogResult} CatalogResult */
/** @typedef {import("../types.js").ResolvedCartLine} ResolvedCartLine */
/** @typedef {import("../types.js").CartSummary} CartSummary */
/** @typedef {import("../types.js").ShippingZone} ShippingZone */
/** @typedef {import("../domain/catalog-repository.js").CatalogRepository} CatalogRepository */
/** @typedef {import("../domain/search-index.js").SearchIndex} SearchIndex */

/**
 * Memoriza una función de N argumentos recordando solo la última llamada.
 * @template {unknown[]} A
 * @template R
 * @param {(...args: A) => R} fn
 * @returns {(...args: A) => R}
 */
function memoizeLast(fn) {
  /** @type {A | null} */
  let lastArgs = null;
  /** @type {R} */
  let lastResult;

  return (...args) => {
    const same = lastArgs !== null
      && lastArgs.length === args.length
      && lastArgs.every((value, index) => Object.is(value, args[index]));

    if (!same) {
      lastResult = fn(...args);
      lastArgs = args;
    }
    return lastResult;
  };
}

/**
 * @param {CatalogRepository} repository
 * @param {SearchIndex} searchIndex
 */
export function createSelectors(repository, searchIndex) {
  const catalogResult = memoizeLast(
    /**
     * @param {AppState["query"]} query
     * @param {AppState["favorites"]} favorites
     * @returns {CatalogResult}
     */
    (query, favorites) => runQuery(query, { repository, searchIndex, favorites: new Set(favorites) }),
  );

  const resolvedCart = memoizeLast(
    /**
     * @param {AppState["cart"]} cart
     * @returns {ResolvedCartLine[]}
     */
    (cart) => resolveCart(cart, repository),
  );

  const cartSummary = memoizeLast(
    /**
     * @param {ResolvedCartLine[]} lines
     * @param {string | null} coupon
     * @param {ShippingZone} zone
     * @returns {CartSummary}
     */
    (lines, coupon, zone) => summarize(lines, coupon, zone),
  );

  return {
    /** @param {AppState} state */
    catalogResult: (state) => catalogResult(state.query, state.favorites),

    /** @param {AppState} state */
    resolvedCart: (state) => resolvedCart(state.cart),

    /**
     * @param {AppState} state
     * @param {ShippingZone} zone
     */
    cartSummary: (state, zone) => cartSummary(resolvedCart(state.cart), state.coupon, zone),
  };
}

/** @typedef {ReturnType<typeof createSelectors>} Selectors */
