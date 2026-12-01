// @ts-check

/**
 * @file Cliente mínimo de la API REST de GitHub.
 * Responsabilidad única: hacer peticiones autenticadas a api.github.com,
 * reintentar las que fallan por causas pasajeras (un corte de red, un 5xx o
 * una pausa que pide el propio GitHub) y convertir los errores definitivos en
 * mensajes que se entiendan.
 *
 * Solo se usan las rutas que necesita el panel; no hay dependencias (Octokit
 * pesa más que todo el panel y no aporta nada para cinco llamadas).
 */

import { totalFromLink } from "./deploy-budget.js";

/** @typedef {import("./github-config.js").GitHubConfig} GitHubConfig */

/**
 * Repositorio y rama con los que trabaja un cliente.
 * @typedef {GitHubConfig & { branch: string }} GitHubTarget
 */

const API = "https://api.github.com";

/** Intentos por petición (el primero más los reintentos) cuando quien llama muestra el avance: al publicar. */
const MAX_TRIES = 4;

/**
 * Intentos en las lecturas que nadie está mirando (abrir el panel, comprobar
 * la clave): un solo reintento rápido y nada de esperar pausas, para no dejar
 * la pantalla en blanco. Si falla, el panel tiene otro camino (lee el catálogo del sitio).
 */
const QUICK_TRIES = 2;

/** Espera antes del primer reintento de un fallo pasajero; se duplica en cada uno. */
const BACKOFF_MS = 1200;

/** Lo máximo que se espera cuando GitHub pide una pausa; si pide más, se avisa y se deja para después. */
const MAX_WAIT_MS = 90_000;

/** Pausa cuando GitHub frena las peticiones sin decir por cuánto tiempo (lo que recomienda su documentación). */
const DEFAULT_RATE_WAIT_MS = 60_000;

/**
 * Error de la API, con lo necesario para que quien llama decida qué hacer:
 * el código HTTP y, si GitHub está pidiendo una pausa, de cuánto es. Hace falta
 * lo segundo porque GitHub usa el mismo código (403) para «sin permiso» y para
 * «demasiadas peticiones», y no deben explicarse igual.
 */
export class GitHubError extends Error {
  /**
   * @param {string} message
   * @param {number} status                 Código HTTP; 0 si no hubo respuesta (sin conexión).
   * @param {number | null} [retryAfterMs]  Pausa que pide GitHub, en milisegundos; null si el error es otro.
   */
  constructor(message, status, retryAfterMs = null) {
    super(message);
    this.name = "GitHubError";
    /** @type {number} */
    this.status = status;
    /** @type {number | null} */
    this.retryAfterMs = retryAfterMs;
  }
}

/**
 * @typedef {Object} RequestOptions
 * @property {"GET" | "POST" | "PATCH"} [method]
 * @property {unknown} [body]
 * @property {(seconds: number) => void} [onWait]
 *   Indica que quien llama puede esperar y lo va a mostrar (publicar): con él se
 *   reintenta más veces y, si GitHub pide una pausa, se espera avisando de cuánto.
 *   Sin él, la petición falla enseguida con el motivo.
 */

/**
 * Piezas que se pueden sustituir en las pruebas.
 * @typedef {Object} ClientDeps
 * @property {typeof fetch} [fetcher]
 * @property {(ms: number) => Promise<void>} [sleep]
 * @property {() => number} [now]
 */

/**
 * @typedef {Object} GitHubClient
 * @property {GitHubTarget} config
 * @property {<T>(path: string, options?: RequestOptions) => Promise<T>} request
 *   Llama a una ruta del repositorio: "" es el propio repositorio, "/git/trees" una subruta.
 * @property {(path: string) => Promise<Blob>} downloadFile
 *   Descarga un archivo de la rama tal cual (sirve también en repositorios privados).
 * @property {(since: Date) => Promise<number>} countCommitsSince
 *   Cuántos commits tiene la rama desde una fecha (cada publicación del panel es uno).
 */

/**
 * ¿Está GitHub pidiendo una pausa? Devuelve cuánto esperar, o null si el error es otro.
 *
 * GitHub responde 403 o 429 tanto por falta de permiso como por demasiadas
 * peticiones; solo las cabeceras (o el mensaje) los distinguen:
 *   - Retry-After: segundos que hay que esperar (límite «secundario», el que
 *     salta al subir muchos archivos seguidos).
 *   - X-RateLimit-Remaining: 0 → se agotó el cupo por hora; vuelve en X-RateLimit-Reset.
 * @param {number} status
 * @param {{ get: (name: string) => string | null }} headers
 * @param {string} apiMessage
 * @param {number} now  Milisegundos (Date.now()).
 * @returns {number | null}  Milisegundos de espera.
 */
export function rateLimitWait(status, headers, apiMessage, now) {
  if (status !== 403 && status !== 429) {
    return null;
  }
  const retryAfter = Number(headers.get("retry-after") ?? "");
  if (Number.isFinite(retryAfter) && retryAfter > 0) {
    return retryAfter * 1000;
  }
  if (headers.get("x-ratelimit-remaining") === "0") {
    const resetSeconds = Number(headers.get("x-ratelimit-reset") ?? "");
    return Number.isFinite(resetSeconds) && resetSeconds > 0 ? Math.max(1000, resetSeconds * 1000 - now) : DEFAULT_RATE_WAIT_MS;
  }
  if (/rate limit/i.test(apiMessage)) {
    return DEFAULT_RATE_WAIT_MS;
  }
  return null;
}

/**
 * Traduce un código HTTP a una explicación con la solución.
 * @param {number} status
 * @param {string} apiMessage
 * @returns {string}
 */
function explain(status, apiMessage) {
  if (status === 401) {
    return "GitHub no aceptó la clave. Puede que haya vencido o que esté mal copiada: crea una nueva y vuelve a ingresarla.";
  }
  if (status === 403) {
    return "La clave no tiene permiso para guardar cambios en la tienda. Crea una clave nueva siguiendo los pasos de «Cambiar clave».";
  }
  if (status === 404) {
    return "No se encontró el repositorio de la tienda, o la clave no tiene acceso a él. Si eres colaborador, acepta primero la invitación y usa una clave «classic».";
  }
  if (status === 409) {
    return "El repositorio está vacío. Sube primero los archivos de la tienda una vez.";
  }
  return `GitHub respondió con un error (${status}): ${apiMessage}`;
}

/**
 * Mensaje cuando GitHub pide una pausa más larga de lo que conviene esperar con la página abierta.
 * @param {number} waitMs
 * @returns {string}
 */
function rateLimitMessage(waitMs) {
  const minutes = Math.max(1, Math.ceil(waitMs / 60_000));
  return `GitHub pide una pausa por la cantidad de peticiones seguidas. Inténtalo de nuevo en ${minutes === 1 ? "1 minuto" : `${minutes} minutos`}; al publicar, lo que ya se subió no se repite.`;
}

/**
 * Mensaje de error que devuelve la API ({ message }), o el texto del estado.
 * @param {Response} response
 * @returns {Promise<string>}
 */
async function readApiMessage(response) {
  try {
    /** @type {{ message?: unknown }} */
    const body = await response.json();
    if (typeof body.message === "string") {
      return body.message;
    }
  } catch {
    // El cuerpo del error no era JSON: se usa el texto del estado.
  }
  return response.statusText;
}

/**
 * @param {number} ms
 * @returns {Promise<void>}
 */
function defaultSleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * @param {GitHubTarget} config
 * @param {ClientDeps} [deps]
 * @returns {GitHubClient}
 */
export function createGitHubClient(config, deps = {}) {
  const fetcher = deps.fetcher ?? ((input, init) => fetch(input, init));
  const sleep = deps.sleep ?? defaultSleep;
  const now = deps.now ?? (() => Date.now());
  const repoBase = `/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}`;

  /**
   * Hace una petición y devuelve la respuesta correcta; reintenta lo pasajero.
   *
   * Repetir es seguro en todas las rutas que usa el panel: los blobs, árboles
   * y commits se nombran por su contenido (crearlos dos veces da el mismo
   * objeto) y mover la rama al mismo commit no cambia nada.
   * @param {string} url
   * @param {RequestInit} init
   * @param {((seconds: number) => void) | undefined} onWait
   * @returns {Promise<Response>}
   */
  async function send(url, init, onWait) {
    const patient = onWait !== undefined;
    const tries = patient ? MAX_TRIES : QUICK_TRIES;
    for (let attempt = 1; ; attempt += 1) {
      const canRetry = attempt < tries;
      const backoff = BACKOFF_MS * 2 ** (attempt - 1);

      /** @type {Response} */
      let response;
      try {
        response = await fetcher(url, init);
      } catch {
        // Sin internet no tiene sentido insistir: se avisa enseguida.
        const offline = typeof navigator !== "undefined" && navigator.onLine === false;
        if (canRetry && !offline) {
          await sleep(backoff);
          continue;
        }
        throw new GitHubError("No hay conexión con GitHub. Revisa tu internet e inténtalo de nuevo.", 0);
      }

      if (response.ok) {
        return response;
      }

      const apiMessage = await readApiMessage(response);
      const wait = rateLimitWait(response.status, response.headers, apiMessage, now());
      if (wait !== null) {
        if (onWait !== undefined && canRetry && wait <= MAX_WAIT_MS) {
          onWait(Math.ceil(wait / 1000));
          await sleep(wait + 500);
          continue;
        }
        throw new GitHubError(rateLimitMessage(wait), response.status, wait);
      }
      if (response.status >= 500 && canRetry) {
        await sleep(backoff);
        continue;
      }
      throw new GitHubError(explain(response.status, apiMessage), response.status);
    }
  }

  /**
   * @template T
   * @param {string} path
   * @param {RequestOptions} [options]
   * @returns {Promise<T>}
   */
  async function request(path, options = {}) {
    /** @type {Record<string, string>} */
    const headers = {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${config.token}`,
      "X-GitHub-Api-Version": "2022-11-28",
    };
    /** @type {RequestInit} */
    const init = { method: options.method ?? "GET", headers, cache: "no-store" };
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(options.body);
    }
    const response = await send(`${API}${repoBase}${path}`, init, options.onWait);
    return /** @type {Promise<T>} */ (response.json());
  }

  /**
   * @param {string} path
   * @returns {Promise<Blob>}
   */
  async function downloadFile(path) {
    const encodedPath = path.split("/").map(encodeURIComponent).join("/");
    const ref = encodeURIComponent(config.branch);
    const response = await send(`${API}${repoBase}/contents/${encodedPath}?ref=${ref}`, {
      headers: {
        Accept: "application/vnd.github.raw+json",
        Authorization: `Bearer ${config.token}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      cache: "no-store",
    }, undefined);
    return response.blob();
  }

  /**
   * Cuenta los commits de la rama desde una fecha.
   *
   * Se pide la lista de uno en uno y se lee de la cabecera Link cuántas páginas
   * hay: una sola petición pequeña en vez de descargar todo el historial del mes.
   * @param {Date} since
   * @returns {Promise<number>}
   */
  async function countCommitsSince(since) {
    const query = new URLSearchParams({ sha: config.branch, since: since.toISOString(), per_page: "1" });
    const response = await send(`${API}${repoBase}/commits?${query}`, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${config.token}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      cache: "no-store",
    }, undefined);
    /** @type {unknown} */
    const page = await response.json();
    return totalFromLink(response.headers.get("link"), Array.isArray(page) ? page.length : 0);
  }

  return { config, request, downloadFile, countCommitsSince };
}
