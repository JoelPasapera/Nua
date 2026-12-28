// @ts-check

/**
 * @file Sincronización entre la URL y el estado, y navegación.
 * Responsabilidad única: mantener coherentes `location.hash` y `state.route` /
 * `state.query`, y ofrecer `openProduct` / `closeProduct`.
 *
 * Flujo:
 *   hash cambia (enlace, Atrás, URL pegada) → se interpreta → setRoute (+ replaceQuery)
 *   query cambia en el catálogo            → replaceHash (sin crear historial)
 *
 * Un enlace de lista compartida (#/lista/…) no toca los filtros: el catálogo
 * sigue como estaba detrás del aviso (js/ui/shared-list.js), y al cerrarlo
 * `closeList` vuelve a su dirección.
 *
 * Abrir una ficha desde el catálogo crea una entrada de historial, así que el botón
 * "Atrás" del navegador o del móvil cierra la ficha y vuelve a los mismos filtros.
 */

import { buildCatalogHash, buildProductHash, listenRoutes, replaceHash } from "../core/router.js";
import { paramsToQuery, queryToParams } from "../domain/query-codec.js";

/** @typedef {import("../types.js").AppState} AppState */
/** @typedef {import("../types.js").Route} Route */
/** @typedef {import("../core/store.js").Store<AppState>} AppStore */
/** @typedef {import("./actions.js").Actions} Actions */
/** @typedef {import("../domain/catalog-repository.js").CatalogRepository} CatalogRepository */

/**
 * @typedef {Object} Navigator
 * @property {(slug: string) => void} openProduct     Crea una entrada de historial.
 * @property {(slug: string) => void} replaceProduct  Cambia de ficha sin crear entrada.
 * @property {() => void} closeProduct
 * @property {() => void} closeList  Deja el enlace de lista compartida y vuelve al catálogo.
 * @property {() => string} catalogHash  Hash del catálogo con la consulta actual.
 */

/**
 * Ruta de catálogo equivalente a una consulta.
 * @param {import("../types.js").CatalogQuery} query
 * @returns {Route}
 */
function parseRestoredRoute(query) {
  return { name: "catalog", params: queryToParams(query) };
}

/**
 * @param {AppStore} store
 * @param {Actions} actions
 * @param {CatalogRepository} repository
 * @returns {Navigator}
 */
export function initUrlSync(store, actions, repository) {
  const limits = {
    categoryIds: new Set(repository.categories.map((category) => category.id)),
    brands: new Set(repository.brands),
  };

  /** Ruta anterior, para saber si la ficha se abrió desde dentro de la tienda. */
  /** @type {Route | null} */
  let previousRoute = null;

  /** true si la entrada de historial de la ficha la creamos nosotros (se puede volver con back()). */
  let productPushedFromCatalog = false;

  /**
   * Consulta que debe sobrevivir al volver con history.back(): si se cambió un
   * filtro desde la ficha (migas, departamentos), la URL anterior ya no vale.
   * @type {import("../types.js").CatalogQuery | null}
   */
  let queryToRestore = null;

  const catalogHash = () => buildCatalogHash(queryToParams(store.getState().query));

  /** @param {Route} route */
  function handleRoute(route) {
    if (route.name === "catalog" && queryToRestore !== null) {
      const restored = queryToRestore;
      queryToRestore = null;
      productPushedFromCatalog = false;
      previousRoute = route;
      actions.replaceQuery(restored);
      replaceHash(buildCatalogHash(queryToParams(restored)));
      actions.setRoute(parseRestoredRoute(restored));
      return;
    }

    if (route.name === "catalog") {
      const fromUrl = paramsToQuery(route.params, limits);
      const current = store.getState().query;
      const differs = queryToParams(fromUrl).toString() !== queryToParams(current).toString();

      if (differs) {
        actions.replaceQuery(fromUrl);
      }
      productPushedFromCatalog = false;
    }

    if (route.name === "product") {
      if (previousRoute === null) {
        // Entrada directa por enlace: no hay catálogo detrás en el historial.
        productPushedFromCatalog = false;
      } else if (previousRoute.name === "catalog") {
        productPushedFromCatalog = true;
      }
      // De ficha a ficha (relacionados) se sustituye la entrada con
      // replaceProduct(), así que el valor anterior sigue siendo correcto.
    }

    previousRoute = route;
    actions.setRoute(route);
  }

  listenRoutes(handleRoute);

  // Refleja la consulta en la URL mientras se está en el catálogo.
  store.select(
    (state) => state.query,
    () => {
      if (store.getState().route.name === "catalog") {
        replaceHash(catalogHash());
      }
    },
    { immediate: false },
  );

  return {
    openProduct(slug) {
      location.hash = buildProductHash(slug);
    },

    replaceProduct(slug) {
      location.replace(buildProductHash(slug));
    },

    closeProduct() {
      if (store.getState().route.name !== "product") {
        return;
      }
      if (productPushedFromCatalog) {
        queryToRestore = store.getState().query;
        history.back();
        return;
      }
      // Se entró directamente a la ficha (enlace compartido): ir al catálogo sin
      // dejar la ficha en el historial.
      location.replace(catalogHash());
    },

    closeList() {
      if (store.getState().route.name !== "list") {
        return;
      }
      // Sin dejar el enlace en el historial: «Atrás» no debe volver a ofrecer la lista.
      location.replace(catalogHash());
    },

    catalogHash,
  };
}
