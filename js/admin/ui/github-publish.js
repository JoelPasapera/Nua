// @ts-check

/**
 * @file Botón «Publicar en la tienda».
 * Responsabilidad única: llevar los cambios del panel al repositorio de GitHub
 * con un clic (fotos nuevas, catálogo y limpieza de fotos sin usar, todo en un
 * solo commit) y mostrar a qué repositorio está conectado el panel.
 *
 * Después, Cloudflare Pages (o GitHub Pages) vuelve a desplegar la tienda por
 * su cuenta en uno o dos minutos.
 */

import { el, requireElement, replaceChildren } from "../../lib/dom.js";
import { pluralize } from "../../lib/format.js";
import { referencedFiles, serializeCatalog } from "../catalog-serializer.js";
import { serializeSettings } from "../../data/store-settings.js";
import { buildShareCards } from "../media/share-cards.js";
import { pendingFilesIn } from "../image-store.js";
import { gitBlobSha } from "../github/git-blob.js";
import { clearGitHubConfig, readGitHubConfig } from "../github/github-config.js";
import { openRepository, publishToGitHub, readSnapshot } from "../github/github-publisher.js";
import { findOrphans } from "../github/publish-plan.js";
import { stockLedgerFile } from "../stock/stock-file.js";
import { confirmAction } from "./confirm-dialog.js";
import { openGitHubConnectDialog } from "./github-connect-dialog.js";
import { ensureValid } from "./validation-dialog.js";

/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../../ui/toast.js").Toaster} Toaster */
/** @typedef {import("./save-status.js").SaveStatus} SaveStatus */

/**
 * @typedef {Object} GitHubPublish
 * @property {() => boolean} isConnected
 * @property {() => Promise<void>} publish
 */

const CATALOG_PATH = "data/catalogo.json";
const SETTINGS_PATH = "data/tienda.json";
const IMAGES_DIR = "assets/productos";

/**
 * Dirección pública de la tienda: la raíz del mismo sitio donde está el panel
 * (https://nua-oficial.pages.dev/admin → https://nua-oficial.pages.dev/).
 * @returns {string}
 */
function storeUrl() {
  return new URL("./", location.href).href;
}

/**
 * Mensaje del commit: dice qué se hizo, para reconocerlo en el historial.
 * @param {number} products
 * @returns {string}
 */
function commitMessage(products) {
  return `Panel: actualiza el catálogo (${pluralize(products, "producto", "productos")})`;
}

/**
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @param {SaveStatus} status
 * @param {{ catalogSha: string | null }} loaded  sha del catálogo con el que se abrió el panel.
 * @returns {GitHubPublish}
 */
export function initGitHubPublish(admin, toast, status, loaded) {
  const button = requireElement("[data-publish]", HTMLButtonElement);
  const info = requireElement("[data-github-info]", HTMLElement);

  /** Versión del catálogo que el panel conoce; sirve para detectar ediciones desde otra computadora. */
  let knownCatalogSha = loaded.catalogSha;

  function renderInfo() {
    const config = readGitHubConfig();
    if (config === null) {
      replaceChildren(info, [
        "Para publicar cambios, ingresa tu clave de GitHub una vez. ",
        el("button", { className: "link-button", text: "Ingresar clave", attrs: { type: "button" }, on: { click: () => void connect() } }),
      ]);
      return;
    }
    replaceChildren(info, [
      "Clave de GitHub guardada en este dispositivo · ",
      el("button", { className: "link-button", text: "Cambiar clave", attrs: { type: "button" }, on: { click: () => void connect() } }),
      " · ",
      el("button", { className: "link-button", text: "Quitar clave", attrs: { type: "button" }, on: { click: () => void disconnect() } }),
    ]);
  }

  /** @returns {Promise<boolean>} true si quedó conectado. */
  async function connect() {
    const config = await openGitHubConnectDialog();
    renderInfo();
    if (config !== null) {
      toast.show("Clave guardada. Ya puedes publicar tus cambios.", { tone: "success" });
    }
    return config !== null;
  }

  async function disconnect() {
    const ok = await confirmAction({
      title: "Quitar la clave de GitHub",
      message: "Se borrará la clave de este dispositivo. Para volver a publicar cambios tendrás que pegarla otra vez.",
      confirmLabel: "Quitar clave",
      danger: true,
    });
    if (ok) {
      clearGitHubConfig();
      renderInfo();
    }
  }

  /**
   * Si el catálogo de GitHub cambió desde que se abrió el panel (otra
   * computadora, edición a mano), pregunta antes de reemplazarlo.
   * @param {Map<string, string>} remoteFiles
   * @returns {Promise<boolean>}
   */
  async function confirmOverwriteIfChanged(remoteFiles) {
    const remoteSha = remoteFiles.get(CATALOG_PATH) ?? null;
    if (knownCatalogSha === null || remoteSha === knownCatalogSha) {
      return true;
    }
    return confirmAction({
      title: "El catálogo cambió en GitHub",
      message: "Alguien guardó otra versión del catálogo después de que abriste el panel (quizá desde otra computadora). Si publicas, esa versión se reemplaza por la tuya. Para conservarla, recarga el panel y vuelve a hacer tus cambios.",
      confirmLabel: "Publicar la mía igual",
      danger: true,
    });
  }

  /** @returns {Promise<void>} */
  async function publish() {
    if (status.isBusy() || !ensureValid(admin)) {
      return;
    }
    let config = readGitHubConfig();
    if (config === null) {
      const connected = await connect();
      config = readGitHubConfig();
      if (!connected || config === null) {
        return;
      }
    }

    const state = admin.store.getState();
    status.start("Conectando con GitHub…");
    try {
      // Primero se lee el repositorio: así se sabe qué tarjetas ya están al día y no se redibujan.
      const { client } = await openRepository(config);
      const snapshot = await readSnapshot(client, (seconds) => status.progress(`GitHub pide una pausa: se reanuda en ${seconds} s…`));
      if (!(await confirmOverwriteIfChanged(snapshot.files))) {
        status.finish();
        return;
      }

      status.progress("Revisando las tarjetas para compartir…");
      const cards = await buildShareCards(state.products, snapshot.files, (done, total) => status.progress(`Tarjetas nuevas para compartir: ${done} de ${total}…`));
      const referenced = referencedFiles(state.products, state.settings, cards.paths.values());
      const catalogText = serializeCatalog(state.products, state.categories, cards.paths, state.popular);
      const catalogBlob = new Blob([catalogText], { type: "application/json" });
      const photos = pendingFilesIn(referenced);
      // La cuenta de pedidos ya descontados va en la misma publicación que el stock al que corresponde.
      const ledgerFile = stockLedgerFile(state);

      /** Fotos borradas en esta publicación, para contarlas en el aviso. */
      let orphanCount = 0;
      const result = await publishToGitHub(client, {
        files: [
          ...photos.map(([path, data]) => ({ path, data })),
          ...cards.files,
          { path: SETTINGS_PATH, data: new Blob([serializeSettings(state.settings)], { type: "application/json" }) },
          ...(ledgerFile === null ? [] : [ledgerFile]),
          { path: CATALOG_PATH, data: catalogBlob },
        ],
        // Las fotos que ya no usa ningún producto se quitan: siguen en el historial de GitHub por si hicieran falta.
        chooseDeletions: (current) => {
          const orphans = findOrphans(current.files, IMAGES_DIR, referenced);
          orphanCount = orphans.length;
          return orphans;
        },
        message: commitMessage(state.products.length),
        onProgress: (text) => status.progress(text),
      });

      knownCatalogSha = await gitBlobSha(new TextEncoder().encode(catalogText));
      // Si se editó algo mientras se publicaba, eso no se subió: sigue pendiente.
      const everythingPublished = admin.markSaved(state);
      status.finish();
      const pendingNote = everythingPublished ? "" : " Cambiaste algo mientras se publicaba: publica otra vez para subirlo.";

      if (result.commitSha === null) {
        toast.show(`No había cambios: la tienda ya está al día.${pendingNote}`, { tone: "success" });
        return;
      }
      const cleanup = orphanCount > 0 ? ` Se quitaron ${pluralize(orphanCount, "foto", "fotos")} que ya no se usaban.` : "";
      toast.show(`Publicado. La tienda se actualiza en 1 o 2 minutos.${cleanup}${pendingNote}`, {
        tone: "success",
        durationMs: 9000,
        action: { label: "Abrir tienda", onClick: () => window.open(storeUrl(), "_blank", "noopener") },
      });
    } catch (error) {
      status.finish();
      toast.show(`No se pudo publicar. ${error instanceof Error ? error.message : String(error)}`, { tone: "warning", durationMs: 12000 });
    }
  }

  button.addEventListener("click", () => void publish());
  renderInfo();

  return {
    isConnected: () => readGitHubConfig() !== null,
    publish,
  };
}
