// @ts-check

/**
 * @file Respuestas HTTP de las funciones.
 * Responsabilidad única: responder JSON sin caché, con el mismo formato en todas las rutas.
 */

/**
 * Lo que Cloudflare Pages pasa a cada función (solo lo que se usa aquí).
 * @typedef {Object} PagesContext
 * @property {Request} request
 * @property {{ MP_ACCESS_TOKEN?: string, ASSETS: { fetch: (input: Request | string | URL) => Promise<Response> } }} env
 */

/**
 * @param {unknown} data
 * @param {number} [status]
 * @returns {Response}
 */
export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/**
 * Error con un mensaje para el cliente.
 * @param {string} message
 * @param {number} status
 * @returns {Response}
 */
export function fail(message, status) {
  return json({ error: message }, status);
}

/**
 * Lee un cuerpo JSON pequeño.
 * @param {Request} request
 * @param {number} maxBytes
 * @returns {Promise<unknown>}  undefined si no es JSON válido o supera el tamaño.
 */
export async function readSmallJson(request, maxBytes) {
  const raw = await request.text();
  if (raw.length > maxBytes) {
    return undefined;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}
