// @ts-check

/**
 * @file Datos de conexión con GitHub.
 * Responsabilidad única: guardar, leer y borrar en este navegador a qué
 * repositorio publica el panel, y saber cuál es el de la tienda por defecto.
 *
 * La rama no se guarda: siempre se publica en la rama principal del
 * repositorio, que se consulta a GitHub en cada sesión.
 *
 * La clave de acceso (token) se guarda solo en el navegador de esta
 * computadora (localStorage). Nunca se sube al repositorio ni sale hacia otro
 * sitio que no sea api.github.com.
 */

/**
 * @typedef {Object} GitHubConfig
 * @property {string} owner   Usuario u organización dueña del repositorio.
 * @property {string} repo    Nombre del repositorio.
 * @property {string} token   Token de acceso con permiso de escritura en «Contents».
 */

/**
 * @typedef {Object} RepoGuess
 * @property {string} owner
 * @property {string} repo
 */

const STORAGE_KEY = "nua:admin:github";

/**
 * Repositorio de la tienda Núa (github.com/JoelPasapera/Nua). La tienda se
 * despliega en Cloudflare Pages desde ahí, así que la dirección del sitio no
 * dice cuál es el repositorio: se deja escrito aquí.
 * @type {Readonly<RepoGuess>}
 */
export const DEFAULT_REPO = Object.freeze({ owner: "JoelPasapera", repo: "Nua" });

/**
 * @param {unknown} value
 * @returns {value is GitHubConfig}
 */
function isConfig(value) {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = /** @type {Record<string, unknown>} */ (value);
  return ["owner", "repo", "token"].every((key) => typeof record[key] === "string" && record[key] !== "");
}

/**
 * Conexión guardada en este navegador, o null si aún no se configuró.
 * @returns {GitHubConfig | null}
 */
export function readGitHubConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return null;
    }
    /** @type {unknown} */
    const parsed = JSON.parse(raw);
    return isConfig(parsed) ? parsed : null;
  } catch {
    // Almacenamiento bloqueado o JSON corrupto: se trata como no configurado.
    return null;
  }
}

/**
 * @param {GitHubConfig} config
 * @returns {void}
 */
export function saveGitHubConfig(config) {
  const { owner, repo, token } = config;
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ owner, repo, token }));
}

/**
 * Olvida la conexión (y el token) en este navegador.
 * @returns {void}
 */
export function clearGitHubConfig() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nada que borrar si el almacenamiento está bloqueado.
  }
}

/**
 * Repositorio que se propone al conectar: el de GitHub Pages si el panel está
 * en *.github.io, y si no (Cloudflare Pages, dominio propio, local) el de la tienda.
 * @param {{ hostname: string, pathname: string }} where
 * @returns {RepoGuess}
 */
export function suggestedRepo(where) {
  return guessRepoFromLocation(where) ?? { ...DEFAULT_REPO };
}

/**
 * Adivina el repositorio a partir de una dirección de GitHub Pages:
 *   https://joel.github.io/nua/admin.html  → joel / nua
 *   https://joel.github.io/admin.html      → joel / joel.github.io
 * Devuelve null si la página no está en *.github.io (dominio propio o local).
 * @param {{ hostname: string, pathname: string }} where
 * @returns {RepoGuess | null}
 */
export function guessRepoFromLocation(where) {
  const host = where.hostname.toLowerCase();
  const suffix = ".github.io";
  if (!host.endsWith(suffix)) {
    return null;
  }
  const owner = host.slice(0, -suffix.length);
  if (owner === "") {
    return null;
  }

  const firstSegment = where.pathname.split("/").filter((part) => part !== "")[0];
  const isProjectSite = firstSegment !== undefined && !firstSegment.includes(".");
  return {
    owner,
    repo: isProjectSite ? firstSegment : host,
  };
}
