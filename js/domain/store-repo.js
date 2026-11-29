// @ts-check

/**
 * @file Repositorio de GitHub de la tienda.
 * Responsabilidad única: nombrar el repositorio donde se publica la tienda.
 * Lo usan el panel (para publicar) y el servidor (para comprobar que quien
 * abre los reclamos desde el panel tiene permiso de escritura en él).
 */

/** Repositorio fijo de la tienda Núa. */
export const STORE_REPO = Object.freeze({ owner: "JoelPasapera", repo: "Nua" });
