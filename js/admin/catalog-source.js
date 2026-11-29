// @ts-check

/**
 * @file Origen del catálogo que edita el panel.
 * Responsabilidad única: decidir de dónde se lee el catálogo al abrir el panel.
 *
 * Si el panel está conectado a GitHub, se lee directo del repositorio: GitHub
 * Pages tarda uno o dos minutos en actualizarse (y su CDN guarda copias unos
 * minutos más), así que leer del sitio publicado justo después de publicar
 * podría traer la versión anterior y pisar los cambios recién hechos.
 * Si no está conectado, o GitHub falla, se lee el archivo del propio sitio.
 */

import { loadCatalog, parseCatalog } from "../data/catalog-loader.js";
import { createGitHubClient } from "./github/github-client.js";
import { readGitHubConfig } from "./github/github-config.js";
import { readSnapshot, readTextFile } from "./github/github-publisher.js";

/** @typedef {import("../data/catalog-loader.js").Catalog} Catalog */

/**
 * @typedef {Object} LoadedCatalog
 * @property {Catalog} catalog
 * @property {"github" | "site"} source
 * @property {string | null} catalogSha  Versión en GitHub (null si se leyó del sitio).
 * @property {string | null} warning     Aviso para mostrar si GitHub falló.
 */

const CATALOG_PATH = "data/catalogo.json";

/**
 * @returns {Promise<LoadedCatalog>}
 * @throws {Error} si no se puede leer de ningún lado.
 */
export async function loadEditableCatalog() {
  const config = readGitHubConfig();
  /** @type {string | null} */
  let warning = null;

  if (config !== null) {
    try {
      const client = createGitHubClient(config);
      const snapshot = await readSnapshot(client);
      const text = await readTextFile(client, snapshot, CATALOG_PATH);
      if (text !== null) {
        return {
          catalog: parseCatalog(JSON.parse(text)),
          source: "github",
          catalogSha: snapshot.files.get(CATALOG_PATH) ?? null,
          warning: null,
        };
      }
      warning = "Tu repositorio aún no tiene data/catalogo.json: se abrió el de este sitio.";
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      warning = `No se pudo leer el catálogo desde GitHub, se abrió el del sitio publicado (puede tener unos minutos de retraso). ${reason}`;
    }
  }

  // Parámetro de tiempo: evita copias en caché del navegador.
  const catalog = await loadCatalog(`${CATALOG_PATH}?t=${Date.now()}`);
  return { catalog, source: "site", catalogSha: null, warning };
}
