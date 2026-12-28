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
import { MONTHLY_BUILDS, budgetLevel, budgetText, daysToNextMonth, monthStart } from "../github/deploy-budget.js";
import { clearGitHubConfig, readGitHubConfig } from "../github/github-config.js";
import { openRepository, publishToGitHub, readSnapshot } from "../github/github-publisher.js";
import { findOrphans } from "../github/publish-plan.js";
import { retiredFilesIn } from "../github/retired-files.js";
import { stockLedgerFile } from "../stock/stock-file.js";
import { confirmAction } from "./confirm-dialog.js";
import { openGitHubConnectDialog } from "./github-connect-dialog.js";
import { ensureValid } from "./validation-dialog.js";

/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../../ui/toast.js").Toaster} Toaster */
/** @typedef {import("./save-status.js").SaveStatus} SaveStatus */
/** @typedef {import("./review-dialog.js").CatalogReview} CatalogReview */
/** @typedef {import("../github/github-client.js").GitHubClient} GitHubClient */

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
 * @param {{ catalogSha: string | null, client: GitHubClient | null }} loaded
 *   sha del catálogo con el que se abrió el panel y, si ya había conexión, el cliente con el que se leyó.
 * @param {CatalogReview} review  Avisa de lo que conviene revisar antes de publicar.
 * @returns {GitHubPublish}
 */
export function initGitHubPublish(admin, toast, status, loaded, review) {
  const button = requireElement("[data-publish]", HTMLButtonElement);
  const info = requireElement("[data-github-info]", HTMLElement);

  /** Versión del catálogo que el panel conoce; sirve para detectar ediciones desde otra computadora. */
  let knownCatalogSha = loaded.catalogSha;

  /**
   * Publicaciones de este mes en la rama principal, y de qué mes es la cuenta.
   * null mientras no se sabe (sin conexión, o GitHub no respondió): el panel funciona igual.
   * @type {{ count: number, month: number } | null}
   */
  let budget = null;

  /**
   * Publicaciones de este mes, si se conocen. Una cuenta del mes pasado ya no vale.
   * @returns {number | null}
   */
  function publishedThisMonth() {
    if (budget === null || budget.month !== monthStart(new Date()).getTime()) {
      return null;
    }
    return budget.count;
  }

  /**
   * Pregunta a GitHub cuántas publicaciones van este mes.
   * @param {GitHubClient} client
   * @returns {Promise<void>}
   */
  async function refreshBudget(client) {
    const month = monthStart(new Date());
    try {
      budget = { count: await client.countCommitsSince(month), month: month.getTime() };
    } catch {
      // Es un dato de apoyo: si no se puede leer, simplemente no se muestra.
      budget = null;
    }
    renderInfo();
  }

  function renderInfo() {
    const config = readGitHubConfig();
    if (config === null) {
      replaceChildren(info, [
        "Para publicar cambios, ingresa tu clave de GitHub una vez. ",
        el("button", { className: "link-button", text: "Ingresar clave", attrs: { type: "button" }, on: { click: () => void connect() } }),
      ]);
      return;
    }
    // Todo va en una sola línea, en tramos que no se parten por dentro: si la ventana es
    // estrecha, la línea se corta entre tramos (admin.css pone el «·» que los separa).
    /** @type {HTMLElement[]} */
    const parts = [
      el("span", { className: "admin-save__part", text: "Clave de GitHub guardada en este dispositivo" }),
      el("span", { className: "admin-save__part" }, [
        el("button", { className: "link-button", text: "Cambiar clave", attrs: { type: "button" }, on: { click: () => void connect() } }),
        " · ",
        el("button", { className: "link-button", text: "Quitar clave", attrs: { type: "button" }, on: { click: () => void disconnect() } }),
      ]),
    ];
    const count = publishedThisMonth();
    if (count !== null) {
      // El alojamiento gratuito vuelve a construir la tienda un número limitado de veces al mes.
      parts.push(el("span", { className: "admin-save__part admin-save__budget", text: budgetText(count, new Date()), dataset: { level: budgetLevel(count), publishBudget: "" } }));
    }
    replaceChildren(info, parts);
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

  /**
   * Si este mes ya se alcanzó el tope de publicaciones del alojamiento, lo dice
   * antes de gastar otra: el cambio se guardaría, pero puede que no se vea.
   * @param {GitHubClient} client
   * @returns {Promise<boolean>}  true si se sigue adelante.
   */
  async function confirmIfOverBudget(client) {
    if (publishedThisMonth() === null) {
      await refreshBudget(client);
    }
    const count = publishedThisMonth();
    if (count === null || budgetLevel(count) !== "over") {
      return true;
    }
    const days = daysToNextMonth(new Date());
    return confirmAction({
      title: "Tope de publicaciones del mes",
      message: `Este mes ya van ${count} publicaciones, y el plan gratuito de Cloudflare vuelve a construir la tienda hasta ${MONTHLY_BUILDS} veces al mes. Tus cambios se guardarán en GitHub, pero puede que la tienda no los muestre hasta que empiece el mes siguiente (${days === 1 ? "mañana" : `faltan ${days} días`}) o hasta que amplíes el plan en Cloudflare.`,
      confirmLabel: "Publicar de todos modos",
    });
  }

  /** @returns {Promise<void>} */
  async function publish() {
    if (status.isBusy() || !ensureValid(admin) || !(await review.confirmBeforeSaving("Publicar"))) {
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
      if (!(await confirmOverwriteIfChanged(snapshot.files)) || !(await confirmIfOverBudget(client))) {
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
      /** Archivos antiguos del programa retirados en esta publicación. */
      let retiredCount = 0;
      const result = await publishToGitHub(client, {
        files: [
          ...photos.map(([path, data]) => ({ path, data })),
          ...cards.files,
          { path: SETTINGS_PATH, data: new Blob([serializeSettings(state.settings)], { type: "application/json" }) },
          ...(ledgerFile === null ? [] : [ledgerFile]),
          { path: CATALOG_PATH, data: catalogBlob },
        ],
        // Las fotos que ya no usa ningún producto se quitan: siguen en el historial de GitHub por si hicieran falta.
        // Y con ellas, los archivos de versiones anteriores del programa que una actualización dejó sueltos.
        chooseDeletions: (current) => {
          const orphans = findOrphans(current.files, IMAGES_DIR, referenced);
          const retired = retiredFilesIn(current.files);
          orphanCount = orphans.length;
          retiredCount = retired.length;
          return [...orphans, ...retired];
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
      // Una publicación más este mes: se cuenta aquí, sin volver a preguntar a GitHub.
      if (budget !== null && publishedThisMonth() !== null) {
        budget = { ...budget, count: budget.count + 1 };
        renderInfo();
      }
      const published = publishedThisMonth();
      const budgetNote = published !== null && budgetLevel(published) !== "ok" ? ` Van ${published} de ${MONTHLY_BUILDS} publicaciones este mes.` : "";
      const cleanup = orphanCount > 0 ? ` Se quitaron ${pluralize(orphanCount, "foto", "fotos")} que ya no se usaban.` : "";
      const tidy = retiredCount > 0 ? ` Se retiraron ${pluralize(retiredCount, "archivo antiguo", "archivos antiguos")} del programa que ya no se usaban.` : "";
      toast.show(`Publicado. La tienda se actualiza en 1 o 2 minutos.${cleanup}${tidy}${budgetNote}${pendingNote}`, {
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
  if (loaded.client !== null) {
    void refreshBudget(loaded.client);
  }

  return {
    isConnected: () => readGitHubConfig() !== null,
    publish,
  };
}
