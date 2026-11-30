// @ts-check

/**
 * @file Respuestas HTTP de las funciones.
 * Responsabilidad única: responder JSON sin caché, con el mismo formato en
 * todas las rutas, leer cuerpos pequeños y convertir los fallos inesperados en
 * una respuesta que la tienda sepa leer.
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
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      // Lo que se declara JSON se trata como JSON: el navegador no intenta adivinar otro tipo.
      "X-Content-Type-Options": "nosniff",
    },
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
 * Lee el cuerpo de una petición como texto, sin pasar de un máximo de bytes.
 *
 * Se lee por trozos y se corta en cuanto se supera el máximo: un cuerpo enorme
 * (o uno que no declara su tamaño) nunca llega a ocupar memoria. Con
 * request.text() primero se cargaría entero y después se mediría.
 * @param {Request} request
 * @param {number} maxBytes
 * @returns {Promise<string | null>}  null si supera el máximo.
 */
async function readTextUpTo(request, maxBytes) {
  // Si el tamaño declarado ya se pasa, ni se empieza a leer.
  const declared = Number(request.headers.get("Content-Length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) {
    return null;
  }
  if (request.body === null) {
    return "";
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let receivedBytes = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    receivedBytes += value.byteLength;
    if (receivedBytes > maxBytes) {
      await reader.cancel();
      return null;
    }
    // stream: true conserva para el siguiente trozo un carácter que haya quedado partido.
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

/**
 * Lee un cuerpo JSON pequeño.
 * @param {Request} request
 * @param {number} maxBytes
 * @returns {Promise<unknown>}  undefined si no es JSON válido o supera el tamaño.
 */
export async function readSmallJson(request, maxBytes) {
  const raw = await readTextUpTo(request, maxBytes);
  if (raw === null) {
    return undefined;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/**
 * Ejecuta el manejador de una ruta y convierte cualquier fallo inesperado (la
 * base de datos caída, un dato corrupto) en un error JSON. Sin esto Cloudflare
 * responde con su propia página de error en HTML, que ni la tienda ni el
 * panel saben interpretar.
 * @param {string} label    Para reconocer la ruta en los registros de Cloudflare.
 * @param {string} message  Lo que verá la persona.
 * @param {() => Promise<Response>} run
 * @returns {Promise<Response>}
 */
export async function guarded(label, message, run) {
  try {
    return await run();
  } catch (error) {
    console.error(`[${label}]`, error);
    return fail(message, 500);
  }
}
