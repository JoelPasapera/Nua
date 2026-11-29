// @ts-check

/**
 * @file Cliente mínimo de la API REST de GitHub.
 * Responsabilidad única: hacer peticiones autenticadas a api.github.com y
 * convertir sus errores en mensajes que se entiendan.
 *
 * Solo se usan las rutas que necesita el panel; no hay dependencias (Octokit
 * pesa más que todo el panel y no aporta nada para cinco llamadas).
 */

/** @typedef {import("./github-config.js").GitHubConfig} GitHubConfig */

/**
 * Repositorio y rama con los que trabaja un cliente.
 * @typedef {GitHubConfig & { branch: string }} GitHubTarget
 */

const API = "https://api.github.com";

/** Error de la API con el código HTTP, para que quien llama decida qué hacer. */
export class GitHubError extends Error {
  /**
   * @param {string} message
   * @param {number} status
   */
  constructor(message, status) {
    super(message);
    this.name = "GitHubError";
    this.status = status;
  }
}

/**
 * @typedef {Object} RequestOptions
 * @property {"GET" | "POST" | "PATCH"} [method]
 * @property {unknown} [body]
 */

/**
 * @typedef {Object} GitHubClient
 * @property {GitHubTarget} config
 * @property {<T>(path: string, options?: RequestOptions) => Promise<T>} request
 *   Llama a una ruta del repositorio: "" es el propio repositorio, "/git/trees" una subruta.
 * @property {(path: string) => Promise<Blob>} downloadFile
 *   Descarga un archivo de la rama tal cual (sirve también en repositorios privados).
 */

/**
 * Traduce un código HTTP a una explicación con la solución.
 * @param {number} status
 * @param {string} apiMessage
 * @returns {string}
 */
function explain(status, apiMessage) {
  if (status === 401) {
    return "GitHub no aceptó la clave de acceso. Puede que haya vencido o que esté mal copiada: crea una nueva y vuelve a conectar.";
  }
  if (status === 403) {
    return "La clave no tiene permiso para escribir en el repositorio. Al crearla, en «Repository permissions» → «Contents», elige «Read and write».";
  }
  if (status === 404) {
    return "No se encontró el repositorio o la rama, o la clave no tiene acceso a ese repositorio. Revisa el usuario, el nombre del repositorio y la rama.";
  }
  if (status === 409) {
    return "El repositorio está vacío. Sube primero los archivos de la tienda una vez.";
  }
  return `GitHub respondió con un error (${status}): ${apiMessage}`;
}

/**
 * @param {GitHubTarget} config
 * @returns {GitHubClient}
 */
export function createGitHubClient(config) {
  const repoBase = `/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}`;

  /**
   * @template T
   * @param {string} path
   * @param {RequestOptions} [options]
   * @returns {Promise<T>}
   */
  async function request(path, options = {}) {
    const url = `${API}${repoBase}${path}`;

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

    let response;
    try {
      response = await fetch(url, init);
    } catch {
      throw new GitHubError("No hay conexión con GitHub. Revisa tu internet e inténtalo de nuevo.", 0);
    }

    if (!response.ok) {
      let apiMessage = response.statusText;
      try {
        /** @type {{ message?: unknown }} */
        const body = await response.json();
        if (typeof body.message === "string") {
          apiMessage = body.message;
        }
      } catch {
        // El cuerpo del error no era JSON: se usa el texto del estado.
      }
      throw new GitHubError(explain(response.status, apiMessage), response.status);
    }

    return /** @type {Promise<T>} */ (response.json());
  }

  /**
   * @param {string} path
   * @returns {Promise<Blob>}
   */
  async function downloadFile(path) {
    const encodedPath = path.split("/").map(encodeURIComponent).join("/");
    const ref = encodeURIComponent(config.branch);
    const response = await fetch(`${API}${repoBase}/contents/${encodedPath}?ref=${ref}`, {
      headers: {
        Accept: "application/vnd.github.raw+json",
        Authorization: `Bearer ${config.token}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      cache: "no-store",
    });
    if (!response.ok) {
      throw new GitHubError(explain(response.status, response.statusText), response.status);
    }
    return response.blob();
  }

  return { config, request, downloadFile };
}
