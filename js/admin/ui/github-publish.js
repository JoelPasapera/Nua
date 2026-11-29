// @ts-check

/**
 * @file Botón «Publicar en la tienda».
 * Responsabilidad única: llevar los cambios del panel al repositorio de GitHub
 * con un clic (fotos nuevas, catálogo y limpieza de fotos sin usar, todo en un
 * solo commit) y mostrar a qué repositorio está conectado el panel.
 *
 * Después, GitHub Pages actualiza la tienda por su cuenta en uno o dos minutos.
 */

import { el, requireElement, replaceChildren } from "../../lib/dom.js";
import { pluralize } from "../../lib/format.js";
import { referencedImages, serializeCatalog } from "../catalog-serializer.js";
import { pendingFilesIn } from "../image-store.js";
import { gitBlobSha } from "../github/git-blob.js";
import { createGitHubClient } from "../github/github-client.js";
import { clearGitHubConfig, readGitHubConfig } from "../github/github-config.js";
import { publishToGitHub, readSnapshot } from "../github/github-publisher.js";
import { findOrphans } from "../github/publish-plan.js";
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
const IMAGES_DIR = "assets/productos";

/**
 * Dirección pública de la tienda en GitHub Pages, deducida del repositorio.
 * @param {import("../github/github-config.js").GitHubConfig} config
 * @returns {string}
 */
function pagesUrl(config) {
  const owner = config.owner.toLowerCase();
  const userSite = `${owner}.github.io`;
  return config.repo.toLowerCase() === userSite ? `https://${userSite}/` : `https://${userSite}/${config.repo}/`;
}

/**
 * Mensaje del commit: dice qué se hizo, para reconocerlo en el historial.
 * @param {number} products
 * @param {number} newPhotos
 * @returns {string}
 */
function commitMessage(products, newPhotos) {
  const photos = newPhotos > 0 ? `, ${pluralize(newPhotos, "foto nueva", "fotos nuevas")}` : "";
  return `Panel: actualiza el catálogo (${pluralize(products, "producto", "productos")}${photos})`;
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
        "Conecta tu repositorio una vez y publica con un clic. ",
        el("button", { className: "link-button", text: "Conectar con GitHub", attrs: { type: "button" }, on: { click: () => void connect() } }),
      ]);
      return;
    }
    replaceChildren(info, [
      "Publica en ",
      el("a", { text: `${config.owner}/${config.repo}`, attrs: { href: `https://github.com/${config.owner}/${config.repo}`, target: "_blank", rel: "noopener" } }),
      ` (rama ${config.branch}) · `,
      el("button", { className: "link-button", text: "Cambiar", attrs: { type: "button" }, on: { click: () => void connect() } }),
      " · ",
      el("button", { className: "link-button", text: "Desconectar", attrs: { type: "button" }, on: { click: () => void disconnect() } }),
    ]);
  }

  /** @returns {Promise<boolean>} true si quedó conectado. */
  async function connect() {
    const config = await openGitHubConnectDialog();
    renderInfo();
    if (config !== null) {
      toast.show(`Conectado a ${config.owner}/${config.repo}. Ya puedes publicar.`, { tone: "success" });
    }
    return config !== null;
  }

  async function disconnect() {
    const ok = await confirmAction({
      title: "Desconectar de GitHub",
      message: "Se borrará la clave de acceso de este navegador. Para volver a publicar tendrás que pegarla otra vez.",
      confirmLabel: "Desconectar",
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

    const client = createGitHubClient(config);
    const state = admin.store.getState();
    const referenced = referencedImages(state.products);
    const catalogText = serializeCatalog(state.products, state.categories);
    const catalogBlob = new Blob([catalogText], { type: "application/json" });
    const photos = pendingFilesIn(referenced);

    status.start("Conectando con GitHub…");
    try {
      const snapshot = await readSnapshot(client);
      if (!(await confirmOverwriteIfChanged(snapshot.files))) {
        status.finish();
        return;
      }

      /** Fotos borradas en esta publicación, para contarlas en el aviso. */
      let orphanCount = 0;
      const result = await publishToGitHub(client, {
        files: [...photos.map(([path, data]) => ({ path, data })), { path: CATALOG_PATH, data: catalogBlob }],
        // Las fotos que ya no usa ningún producto se quitan: siguen en el historial de GitHub por si hicieran falta.
        chooseDeletions: (current) => {
          const orphans = findOrphans(current.files, IMAGES_DIR, referenced);
          orphanCount = orphans.length;
          return orphans;
        },
        message: commitMessage(state.products.length, photos.length / 2),
        onProgress: (text) => status.progress(text),
      });

      knownCatalogSha = await gitBlobSha(new TextEncoder().encode(catalogText));
      admin.markSaved();
      status.finish();

      if (result.commitSha === null) {
        toast.show("No había cambios: la tienda ya está al día.", { tone: "success" });
        return;
      }
      const cleanup = orphanCount > 0 ? ` Se quitaron ${pluralize(orphanCount, "foto", "fotos")} que ya no se usaban.` : "";
      toast.show(`Publicado. La tienda se actualiza en 1 o 2 minutos.${cleanup}`, {
        tone: "success",
        durationMs: 9000,
        action: { label: "Abrir tienda", onClick: () => window.open(pagesUrl(config), "_blank", "noopener") },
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
