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
import { EMPTY_LEDGER, STOCK_LEDGER_PATH, parseLedger } from "./stock/stock-ledger.js";

/** @typedef {import("../data/catalog-loader.js").Catalog} Catalog */

/**
 * @typedef {Object} LoadedCatalog
 * @property {Catalog} catalog
 * @property {import("../data/store-settings.js").StoreSettings} settings  WhatsApp y Yape.
 * @property {import("./stock/stock-ledger.js").StockLedger} stockLedger  Pedidos cuyo stock ya se descontó.
 * @property {"github" | "site"} source
 * @property {string | null} catalogSha  Versión en GitHub (null si se leyó del sitio).
 * @property {string | null} warning     Aviso para mostrar si GitHub falló.
 * @property {import("./github/github-client.js").GitHubClient | null} client
 *   Cliente ya abierto sobre la rama principal (null si no hay conexión).
 */

const CATALOG_PATH = "data/catalogo.json";
const SETTINGS_PATH = "data/tienda.json";

/**
 * Cómo lee el panel el catálogo: con los productos ocultos. La tienda los
 * descarta al leerlo; el panel es el único sitio donde se ven y se editan, y si
 * no los conservara desaparecerían del catálogo en la siguiente publicación.
 * @type {import("../data/catalog-loader.js").ParseOptions}
 */
const PANEL_PARSE = Object.freeze({ includeHidden: true });

/**
 * Lee la cuenta de pedidos ya descontados a partir del texto del archivo.
 * Si el archivo no existe o no se entiende, se parte de una cuenta vacía.
 * @param {string | null} text
 * @returns {import("./stock/stock-ledger.js").StockLedger}
 */
function ledgerFromText(text) {
  if (text === null) {
    return EMPTY_LEDGER;
  }
  try {
    return parseLedger(JSON.parse(text));
  } catch {
    return EMPTY_LEDGER;
  }
}

/**
 * Lee la cuenta desde el sitio publicado. Nunca falla: un sitio que aún no la
 * tiene responde con otra cosa (un 404, o la portada), y entonces está vacía.
 * @returns {Promise<import("./stock/stock-ledger.js").StockLedger>}
 */
async function loadLedgerFromSite() {
  try {
    const response = await fetch(`${STOCK_LEDGER_PATH}?t=${Date.now()}`, { headers: { Accept: "application/json" } });
    return ledgerFromText(response.ok ? await response.text() : null);
  } catch {
    return EMPTY_LEDGER;
  }
}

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
        const ledgerText = await readTextFile(client, snapshot, STOCK_LEDGER_PATH);
        return {
          catalog: parseCatalog(JSON.parse(text), PANEL_PARSE),
          // Si el repositorio aún no tiene data/tienda.json, se parte de los datos por defecto.
          settings: settingsText === null ? structuredClone(DEFAULT_SETTINGS) : parseSettings(JSON.parse(settingsText)),
          stockLedger: ledgerFromText(ledgerText),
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
  const [catalog, settings, stockLedger] = await Promise.all([
    loadCatalog(`${CATALOG_PATH}?t=${Date.now()}`, undefined, PANEL_PARSE),
    loadStoreSettings(`${SETTINGS_PATH}?t=${Date.now()}`),
    loadLedgerFromSite(),
  ]);
  return { catalog, settings, stockLedger, source: "site", catalogSha: null, warning, client: null };
}
