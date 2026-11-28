// @ts-check

/**
 * @file Enrutador por hash.
 * Responsabilidad única: traducir `location.hash` a una Route y viceversa.
 *
 * Se usa el hash (y no la History API con rutas reales) para que la tienda funcione
 * servida desde cualquier carpeta estática, incluido GitHub Pages, sin reescrituras
 * en el servidor.
 *
 * Formatos:
 *   #/?q=tinta&cat=tintas&p=2   → catálogo con parámetros
 *   #/producto/cuaderno-cosido  → ficha de producto
 */

/** @typedef {import("../types.js").Route} Route */

const PRODUCT_PREFIX = "/producto/";

/**
 * Convierte un hash en una Route. Cualquier cosa desconocida es el catálogo.
 * @param {string} hash  Por ejemplo, "#/producto/x?y=1".
 * @returns {Route}
 */
export function parseHash(hash) {
  const withoutMark = hash.startsWith("#") ? hash.slice(1) : hash;
  const questionIndex = withoutMark.indexOf("?");

  const path = questionIndex === -1 ? withoutMark : withoutMark.slice(0, questionIndex);
  const search = questionIndex === -1 ? "" : withoutMark.slice(questionIndex + 1);
  const params = new URLSearchParams(search);

  if (path.startsWith(PRODUCT_PREFIX)) {
    const slug = decodeURIComponent(path.slice(PRODUCT_PREFIX.length));
    if (slug.length > 0) {
      return { name: "product", slug, params };
    }
  }

  return { name: "catalog", params };
}

/**
 * @param {URLSearchParams} params
 * @returns {string}
 */
export function buildCatalogHash(params) {
  const search = params.toString();
  return search.length > 0 ? `#/?${search}` : "#/";
}

/**
 * @param {string} slug
 * @returns {string}
 */
export function buildProductHash(slug) {
  return `#${PRODUCT_PREFIX}${encodeURIComponent(slug)}`;
}

/**
 * Sustituye el hash actual sin crear una entrada nueva en el historial
 * (para reflejar filtros sin llenar el botón "Atrás").
 * @param {string} hash
 * @returns {void}
 */
export function replaceHash(hash) {
  if (location.hash === hash) {
    return;
  }
  history.replaceState(history.state, "", hash);
}

/**
 * Escucha los cambios de hash y avisa con la ruta ya interpretada.
 * Llama a `onRoute` una vez al iniciar.
 * @param {(route: Route) => void} onRoute
 * @returns {() => void} Cancela la escucha.
 */
export function listenRoutes(onRoute) {
  const handle = () => {
    onRoute(parseHash(location.hash));
  };

  window.addEventListener("hashchange", handle);
  handle();

  return () => {
    window.removeEventListener("hashchange", handle);
  };
}
