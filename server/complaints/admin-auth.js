// @ts-check

/**
 * @file Acceso del panel a los reclamos.
 * Responsabilidad única: decidir si una petición viene de alguien que puede
 * administrar la tienda. Se reutiliza la misma clave de GitHub con la que el
 * panel publica: se le pregunta a GitHub si esa clave puede escribir en el
 * repositorio de la tienda. La clave no se guarda en ningún sitio.
 */

import { STORE_REPO } from "../../js/domain/store-repo.js";

/**
 * Clave enviada en "Authorization: Bearer …", o null.
 * @param {Request} request
 * @returns {string | null}
 */
export function bearerToken(request) {
  const header = request.headers.get("Authorization") ?? "";
  const match = /^Bearer\s+([A-Za-z0-9_\-.]{20,255})$/.exec(header.trim());
  return match === null ? null : match[1];
}

/**
 * ¿La clave tiene permiso de escritura en el repositorio de la tienda?
 * @param {string} token
 * @param {typeof fetch} [fetcher]  Para pruebas.
 * @param {string} [apiBase]        Para pruebas locales con un GitHub simulado (variable GITHUB_API_URL).
 * @returns {Promise<boolean>}
 */
export async function canAdminister(token, fetcher = fetch, apiBase = "https://api.github.com") {
  try {
    const response = await fetcher(`${apiBase}/repos/${STORE_REPO.owner}/${STORE_REPO.repo}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "nua-tienda",
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });
    if (!response.ok) {
      return false;
    }
    const data = /** @type {{ permissions?: { push?: boolean, admin?: boolean } }} */ (await response.json());
    return data.permissions?.push === true || data.permissions?.admin === true;
  } catch {
    return false;
  }
}
