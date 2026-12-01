// @ts-check

/**
 * @file Datos de conexión con GitHub.
 * Responsabilidad única: saber a qué repositorio publica el panel (siempre el
 * de la tienda, fijo) y guardar, leer y borrar en este navegador la clave de
 * acceso de quien publica.
 *
 * La rama no se guarda: siempre se publica en la rama principal del
 * repositorio, que se consulta a GitHub en cada sesión.
 *
 * La clave (token) se guarda solo en el navegador de esta computadora
 * (localStorage). Nunca se sube al repositorio. Solo viaja a api.github.com y,
 * para ver los reclamos, a /api/reclamos de la propia tienda, que únicamente la
 * usa para preguntar a GitHub si quien la envía puede escribir en el repositorio.
 */

import { OWNER_STORAGE_KEY } from "../../domain/owner-mark.js";
import { STORE_REPO } from "../../domain/store-repo.js";

/**
 * @typedef {Object} GitHubConfig
 * @property {string} owner   Usuario dueño del repositorio.
 * @property {string} repo    Nombre del repositorio.
 * @property {string} token   Token de acceso con permiso de escritura en «Contents».
 */

/**
 * Repositorio de la tienda Núa (github.com/JoelPasapera/Nua), desplegado en
 * Cloudflare Pages. Es fijo: el panel no ofrece cambiarlo.
 */
export { STORE_REPO };

const STORAGE_KEY = OWNER_STORAGE_KEY;

/**
 * Conexión guardada en este navegador, o null si aún no se pegó la clave.
 * Solo se lee la clave guardada; el repositorio siempre es el de la tienda.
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
    const token = typeof parsed === "object" && parsed !== null ? /** @type {Record<string, unknown>} */ (parsed).token : undefined;
    if (typeof token !== "string" || token === "") {
      return null;
    }
    return { ...STORE_REPO, token };
  } catch {
    // Almacenamiento bloqueado o JSON corrupto: se trata como no configurado.
    return null;
  }
}

/**
 * Guarda la clave en este navegador.
 * @param {string} token
 * @returns {void}
 */
export function saveGitHubToken(token) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ token }));
}

/**
 * Olvida la clave en este navegador.
 * @returns {void}
 */
export function clearGitHubConfig() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nada que borrar si el almacenamiento está bloqueado.
  }
}
