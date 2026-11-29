// @ts-check

/**
 * @file Origen del catálogo que edita el panel.
 * Responsabilidad única: decidir de dónde se lee el catálogo al abrir el panel.
 *
 * Si el panel está conectado a GitHub, se lee directo de la rama principal del
 * repositorio: el sitio (Cloudflare Pages o GitHub Pages) tarda uno o dos
 * minutos en volver a desplegarse, así que leerlo justo después de publicar
 * podría traer la versión anterior y pisar los cambios recién hechos.
 * Si no está conectado, o GitHub falla, se lee el archivo del propio sitio.
 */

import { loadCatalog, parseCatalog } from "../data/catalog-loader.js";
import { DEFAULT_SETTINGS, loadStoreSettings, parseSettings } from "../data/store-settings.js";
import { readGitHubConfig } from "./github/github-config.js";
import { openRepository, readSnapshot, readTextFile } from "./github/github-publisher.js";

/** @typedef {import("../data/catalog-loader.js").Catalog} Catalog */

/**
 * @typedef {Object} LoadedCatalog
 * @property {Catalog} catalog
 * @property {import("../data/store-settings.js").StoreSettings} settings  WhatsApp y Yape.
 * @property {"github" | "site"} source
 * @property {string | null} catalogSha  Versión en GitHub (null si se leyó del sitio).
 * @property {string | null} warning     Aviso para mostrar si GitHub falló.
 * @property {import("./github/github-client.js").GitHubClient | null} client
 *   Cliente ya abierto sobre la rama principal (null si no hay conexión).
 */

const CATALOG_PATH = "data/catalogo.json";
const SETTINGS_PATH = "data/tienda.json";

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
      const { client } = await openRepository(config);
      const snapshot = await readSnapshot(client);
      const text = await readTextFile(client, snapshot, CATALOG_PATH);
      if (text !== null) {
        const settingsText = await readTextFile(client, snapshot, SETTINGS_PATH);
        return {
          catalog: parseCatalog(JSON.parse(text)),
          // Si el repositorio aún no tiene data/tienda.json, se parte de los datos por defecto.
          settings: settingsText === null ? structuredClone(DEFAULT_SETTINGS) : parseSettings(JSON.parse(settingsText)),
          source: "github",
          catalogSha: snapshot.files.get(CATALOG_PATH) ?? null,
          warning: null,
          client,
        };
      }
      warning = "Tu repositorio aún no tiene data/catalogo.json: se abrió el de este sitio.";
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      warning = `No se pudo leer el catálogo desde GitHub, se abrió el del sitio publicado (puede tener unos minutos de retraso). ${reason}`;
    }
  }

  // Parámetro de tiempo: evita copias en caché del navegador.
  const [catalog, settings] = await Promise.all([
    loadCatalog(`${CATALOG_PATH}?t=${Date.now()}`),
    loadStoreSettings(`${SETTINGS_PATH}?t=${Date.now()}`),
  ]);
  return { catalog, settings, source: "site", catalogSha: null, warning, client: null };
}
