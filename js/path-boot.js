// @ts-check

/**
 * @file Convierte /p/<producto> y /c/<categoría> en la ruta interna de la tienda.
 * Responsabilidad única: antes de que arranque la tienda, cambiar la dirección
 * (sin recargar) a la ruta por hash que entiende el enrutador:
 *   /p/jabon-de-cafe  → /#/producto/jabon-de-cafe
 *   /c/jabones        → /#/?cat=jabones
 * El servidor ya entregó esa página con sus datos para Google (server/store-page.js).
 * Es un script clásico, síncrono en <head>, para que corra antes que el enrutador.
 * La misma regla está en pathToHash() de js/core/router.js (probada en tests/).
 */
(function bootFromPath() {
  const match = /^\/([pc])\/([^/]+)\/?$/.exec(location.pathname);
  if (match === null) {
    return;
  }
  const kind = match[1];
  const id = match[2];
  const hash = kind === "p" ? `#/producto/${id}` : `#/?cat=${id}`;
  history.replaceState(history.state, "", `/${location.search}${hash}`);
})();
