// @ts-check

/**
 * @file Datos de la tienda pedidos por adelantado.
 * Responsabilidad única: pedir el catálogo y los datos de la tienda en cuanto
 * arranca la página, sin esperar a que lleguen los módulos de la tienda, y
 * guardar las respuestas hasta que la tienda las recoja.
 *
 * Por qué así y no con <link rel="preload"> en el HTML: una precarga solo sirve
 * si el navegador la da por buena cuando el código hace luego la petición de
 * verdad, y con la página atendida por el service worker (toda visita que no
 * sea la primera) no lo hace: pedía cada archivo dos veces. Pasando la
 * respuesta de mano en mano hay siempre una sola petición.
 */

/** Ruta del catálogo, relativa a index.html. Para usar una API, cambia esta URL. */
export const CATALOG_URL = "data/catalogo.json";

/** WhatsApp, Yape y datos de compra de la tienda; se editan desde el panel. */
export const SETTINGS_URL = "data/tienda.json";

/** Respuestas en camino, por dirección. */
/** @type {Map<string, Promise<Response>>} */
const underway = new Map();

/**
 * Pide ya el catálogo y los datos de la tienda.
 * @returns {void}
 */
export function requestStoreData() {
  for (const url of [CATALOG_URL, SETTINGS_URL]) {
    const response = fetch(url, { headers: { Accept: "application/json" } });
    // Si falla antes de que la tienda la recoja, que no cuente como un error
    // sin atender: quien la recoja se encontrará el fallo y sabrá qué hacer.
    response.catch(() => undefined);
    underway.set(url, response);
  }
}

/**
 * Entrega la respuesta pedida por adelantado y la olvida: sirve una sola vez
 * (un reintento tiene que volver a pedirla a la red).
 * @param {string} url
 * @returns {Promise<Response> | undefined}  undefined si no se pidió o ya se entregó.
 */
export function takeEarlyResponse(url) {
  const response = underway.get(url);
  underway.delete(url);
  return response;
}
