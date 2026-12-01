// @ts-check

/**
 * @file Acciones: la única vía para cambiar el estado.
 * Responsabilidad única: traducir intenciones de la interfaz ("añadir al carrito",
 * "filtrar por marca") en actualizaciones inmutables del almacén.
 *
 * Regla: cualquier cambio de filtro u orden vuelve a la página 1; solo setPage
 * cambia la página.
 */

import * as cart from "../domain/cart.js";
import { DEFAULT_QUERY } from "../domain/catalog-query.js";
import { withSentOrder } from "../domain/past-orders.js";
import { RECENT_LIMIT } from "../data/commerce-rules.js";

/** @typedef {import("../types.js").AppState} AppState */
/** @typedef {import("../types.js").CatalogQuery} CatalogQuery */
/** @typedef {import("../types.js").SortKey} SortKey */
/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("../types.js").Route} Route */
/** @typedef {import("../types.js").CatalogView} CatalogView */
/** @typedef {import("../types.js").Theme} Theme */
/** @typedef {import("../core/store.js").Store<AppState>} AppStore */
/** @typedef {import("../domain/catalog-repository.js").CatalogRepository} CatalogRepository */

/** @typedef {"inStock" | "onSale" | "favoritesOnly"} QueryFlag */

/**
 * @typedef {ReturnType<typeof createActions>} Actions
 */

/**
 * @param {AppStore} store
 * @param {CatalogRepository} repository
 */
export function createActions(store, repository) {
  /**
   * Modifica la consulta y vuelve a la página 1.
   * @param {(query: CatalogQuery) => Partial<CatalogQuery>} change
   */
  function patchQuery(change) {
    store.update((state) => ({
      ...state,
      query: { ...state.query, ...change(state.query), page: 1 },
    }));
  }

  return {
    /* ---------------------------- Catálogo ---------------------------- */

    /** @param {string} text */
    setText(text) {
      patchQuery(() => ({ text }));
    },

    /** @param {string} category  "" para todas. */
    setCategory(category) {
      patchQuery(() => ({ category }));
    },

    /** @param {string} brand */
    toggleBrand(brand) {
      patchQuery((query) => {
        const has = query.brands.includes(brand);
        const brands = has ? query.brands.filter((item) => item !== brand) : [...query.brands, brand];
        return { brands };
      });
    },

    /**
     * @param {number | null} priceMin  Céntimos.
     * @param {number | null} priceMax  Céntimos.
     */
    setPriceRange(priceMin, priceMax) {
      // Si se escriben al revés, se intercambian en lugar de dar cero resultados.
      if (priceMin !== null && priceMax !== null && priceMin > priceMax) {
        patchQuery(() => ({ priceMin: priceMax, priceMax: priceMin }));
        return;
      }
      patchQuery(() => ({ priceMin, priceMax }));
    },

    /** @param {number} minRating */
    setMinRating(minRating) {
      patchQuery(() => ({ minRating }));
    },

    /**
     * @param {QueryFlag} flag
     * @param {boolean} value
     */
    setFlag(flag, value) {
      patchQuery(() => ({ [flag]: value }));
    },

    /** @param {SortKey} sort */
    setSort(sort) {
      patchQuery(() => ({ sort }));
    },

    /** @param {number} page */
    setPage(page) {
      store.update((state) => ({ ...state, query: { ...state.query, page } }));
    },

    /** Quita filtros pero conserva el texto y el orden. */
    resetFilters() {
      store.update((state) => ({
        ...state,
        query: { ...DEFAULT_QUERY, text: state.query.text, sort: state.query.sort },
      }));
    },

    /**
     * Sustituye la consulta completa (al leerla de la URL).
     * @param {CatalogQuery} query
     */
    replaceQuery(query) {
      store.update((state) => ({ ...state, query }));
    },

    /* ---------------------------- Carrito ---------------------------- */

    /**
     * @param {Product} product
     * @param {string} variantId
     * @param {number} qty
     * @returns {number} Unidades que entraron de verdad: 0 si ya no cabe ninguna,
     *   menos de `qty` si el stock (o el máximo por línea) no alcanzó para todas.
     */
    addToCart(product, variantId, qty) {
      const before = store.getState().cart;
      const after = cart.addToCart(before, product, variantId, qty);
      const added = cart.countItems(after) - cart.countItems(before);

      if (added > 0) {
        store.update((state) => ({ ...state, cart: after }));
      }
      return Math.max(0, added);
    },

    /**
     * @param {string} key
     * @param {number} qty
     */
    setLineQty(key, qty) {
      store.update((state) => {
        const line = state.cart.find((item) => cart.lineKey(item.productId, item.variantId) === key);
        const product = line === undefined ? undefined : repository.byId.get(line.productId);
        if (product === undefined) {
          return state;
        }
        const max = cart.maxQtyForLine(state.cart, product, /** @type {import("../types.js").CartLine} */ (line).variantId);
        return { ...state, cart: cart.setLineQty(state.cart, key, qty, max) };
      });
    },

    /** @param {string} key */
    removeLine(key) {
      store.update((state) => ({ ...state, cart: cart.removeLine(state.cart, key) }));
    },

    /**
     * Restaura una línea eliminada (para el botón "Deshacer"). Si mientras
     * tanto se volvió a añadir el mismo producto, las dos se unen.
     * @param {import("../types.js").CartLine} line
     * @param {number} index
     */
    restoreLine(line, index) {
      store.update((state) => {
        const next = [...state.cart];
        next.splice(Math.min(index, next.length), 0, line);
        return { ...state, cart: cart.normalizeCart(next, repository) };
      });
    },

    /**
     * Restaura una lista completa (para «Deshacer» tras vaciarla). Lo que se
     * haya añadido después de vaciarla se conserva, al final.
     * @param {import("../types.js").CartLine[]} lines
     */
    restoreCart(lines) {
      store.update((state) => ({ ...state, cart: cart.normalizeCart([...lines, ...state.cart], repository) }));
    },

    clearCart() {
      store.update((state) => ({ ...state, cart: [] }));
    },


    /* ---------------------------- Preferencias ---------------------------- */

    /** @param {string} productId */
    toggleFavorite(productId) {
      store.update((state) => {
        const has = state.favorites.includes(productId);
        const favorites = has
          ? state.favorites.filter((id) => id !== productId)
          : [productId, ...state.favorites];
        return { ...state, favorites };
      });
    },

    /**
     * Anota que la lista actual se acaba de enviar, para poder repetirla otro día.
     * @param {string} reference  Código del pedido con el que se envió.
     */
    recordSentOrder(reference) {
      store.update((state) => {
        const pastOrders = withSentOrder(state.pastOrders, { reference, sentAt: Date.now(), lines: state.cart });
        return pastOrders === state.pastOrders ? state : { ...state, pastOrders };
      });
    },

    /** @param {string} productId */
    markViewed(productId) {
      store.update((state) => {
        if (state.recent[0] === productId) {
          return state;
        }
        const recent = [productId, ...state.recent.filter((id) => id !== productId)].slice(0, RECENT_LIMIT);
        return { ...state, recent };
      });
    },

    /** @param {CatalogView} view */
    setView(view) {
      store.update((state) => (state.view === view ? state : { ...state, view }));
    },

    /** @param {Theme} theme */
    setTheme(theme) {
      store.update((state) => (state.theme === theme ? state : { ...state, theme }));
    },

    /** @param {Route} route */
    setRoute(route) {
      store.update((state) => ({ ...state, route }));
    },
  };
}
