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
 *   #/?q=tinta&cat=tintas&p=2       → catálogo con parámetros
 *   #/producto/cuaderno-cosido      → ficha de producto
 *   #/lista/p005.coco.4/p039.2      → lista compartida (su contenido lo lee js/domain/list-link.js)
 */

import { decodeUriPart } from "../lib/uri.js";

/** @typedef {import("../types.js").Route} Route */

const PRODUCT_PREFIX = "/producto/";
const LIST_PREFIX = "/lista/";

/**
 * Convierte un hash en una Route. Cualquier cosa desconocida o mal formada es el catálogo.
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
    // Un enlace cortado ("%E0%A4") no se puede decodificar: se trata como el catálogo.
    const slug = decodeUriPart(path.slice(PRODUCT_PREFIX.length));
    if (slug !== null && slug.length > 0) {
      return { name: "product", slug, params };
    }
  }

  if (path.startsWith(LIST_PREFIX)) {
    // La lista se entrega tal como viene: sus barras y puntos son parte del formato.
    const code = path.slice(LIST_PREFIX.length);
    if (code.length > 0) {
      return { name: "list", code, params };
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
 * @param {string} code  La lista ya escrita para la dirección (encodeListCode en js/domain/list-link.js).
 * @returns {string}
 */
export function buildListHash(code) {
  return `#${LIST_PREFIX}${code}`;
}

/**
 * Ruta interna equivalente a una página del servidor:
 * "/p/<slug>" → "#/producto/<slug>"; "/c/<id>" → "#/?cat=<id>"; otra cosa → null.
 * (js/path-boot.js aplica la misma regla al cargar.)
 * @param {string} pathname
 * @returns {string | null}
 */
export function pathToHash(pathname) {
  const match = /^\/([pc])\/([^/]+)\/?$/.exec(pathname);
  if (match === null) {
    return null;
  }
  return match[1] === "p" ? `#${PRODUCT_PREFIX}${match[2]}` : `#/?cat=${match[2]}`;
}

/**
 * Dirección pública de un producto, la que se comparte y lee Google.
 * @param {string} slug
 * @returns {string}
 */
export function productPath(slug) {
  return `/p/${encodeURIComponent(slug)}`;
}

/**
 * Dirección pública de una categoría.
 * @param {string} categoryId
 * @returns {string}
 */
export function categoryPagePath(categoryId) {
  return `/c/${encodeURIComponent(categoryId)}`;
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
