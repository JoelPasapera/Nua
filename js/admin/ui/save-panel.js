// @ts-check

/**
 * @file Guardado local del catálogo (alternativa a publicar en GitHub).
 * Responsabilidad única: escribir el catálogo y las fotos nuevas en la carpeta
 * del proyecto (Chrome/Edge) o descargarlos en un ZIP.
 *
 * Orden de escritura: primero las fotos y al final data/catalogo.json, para que
 * el catálogo nunca apunte a una foto que aún no existe.
 */

import { el, requireElement, replaceChildren } from "../../lib/dom.js";
import { pluralize } from "../../lib/format.js";
import { referencedFiles, serializeCatalog } from "../catalog-serializer.js";
import { buildShareCards } from "../media/share-cards.js";
import { serializeSettings } from "../../data/store-settings.js";
import { pendingFilesIn } from "../image-store.js";
import { canWriteFolders, deleteFile, getProjectFolder, listFiles, rememberedFolderName, writeFile } from "../project-folder.js";
import { stockLedgerFile } from "../stock/stock-file.js";
import { createZip } from "../zip-writer.js";
import { confirmAction } from "./confirm-dialog.js";
import { ensureValid } from "./validation-dialog.js";

/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../../ui/toast.js").Toaster} Toaster */
/** @typedef {import("./save-status.js").SaveStatus} SaveStatus */
/** @typedef {import("./review-dialog.js").CatalogReview} CatalogReview */

/**
 * @typedef {Object} LocalSave
 * @property {() => Promise<void>} saveDefault  Carpeta si el navegador puede; si no, ZIP.
 */

const CATALOG_PATH = "data/catalogo.json";
const SETTINGS_PATH = "data/tienda.json";
const IMAGES_DIR = "assets/productos";

/**
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @param {SaveStatus} status
 * @param {CatalogReview} review  Avisa de lo que conviene revisar antes de guardar.
 * @returns {LocalSave}
 */
export function initSavePanel(admin, toast, status, review) {
  const saveButton = requireElement("[data-save-folder]", HTMLButtonElement);
  const zipButton = requireElement("[data-save-zip]", HTMLButtonElement);
  const folderInfo = requireElement("[data-folder-info]", HTMLElement);

  /** Rutas ya escritas en la carpeta en esta sesión (no se reescriben). */
  /** @type {Set<string>} */
  const written = new Set();

  if (!canWriteFolders()) {
    // Firefox y Safari no pueden escribir en carpetas: solo queda el ZIP.
    saveButton.hidden = true;
    folderInfo.textContent = "Este navegador no permite guardar en una carpeta: usa el ZIP y descomprímelo dentro de la carpeta de la tienda.";
  } else {
    void rememberedFolderName().then((name) => renderFolderInfo(name));
  }

  /** @param {string | null} name */
  function renderFolderInfo(name) {
    if (name === null) {
      folderInfo.textContent = "La primera vez te pedirá elegir la carpeta de la tienda.";
      return;
    }
    const change = el("button", {
      className: "link-button",
      text: "Cambiar",
      attrs: { type: "button" },
      on: { click: () => void save({ forceChoose: true }) },
    });
    replaceChildren(folderInfo, ["Carpeta: ", el("strong", { text: name }), " · ", change]);
  }

  /**
   * Guarda en la carpeta del proyecto.
   * @param {{ forceChoose?: boolean }} [options]
   * @returns {Promise<void>}
   */
  async function save(options = {}) {
    if (status.isBusy() || !ensureValid(admin) || !(await review.confirmBeforeSaving("Guardar"))) {
      return;
    }

    /** @type {import("../project-folder.js").DirectoryHandle} */
    let root;
    try {
      root = await getProjectFolder(options);
    } catch (error) {
      // Cerrar el selector de carpetas no es un error que haya que mostrar.
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      toast.show(error instanceof Error ? error.message : String(error), { tone: "warning", durationMs: 8000 });
      return;
    }
    renderFolderInfo(root.name);

    const state = admin.store.getState();
    status.start("Preparando las tarjetas para compartir…");
    /** @type {Set<string>} */
    let referenced;
    /** @type {Array<[string, Blob]>} */
    let toWrite;
    // Todo dentro del try: si algo falla, el panel no puede quedarse bloqueado en «Guardando…».
    try {
      const cards = await buildShareCards(state.products, new Map(), (done, total) => status.progress(`Tarjetas para compartir: ${done} de ${total}…`));
      referenced = referencedFiles(state.products, state.settings, cards.paths.values());
      toWrite = pendingFilesIn(referenced).filter(([path]) => !written.has(path));

      status.progress("Guardando…");
      for (const card of cards.files) {
        await writeFile(root, card.path, card.data);
      }
      for (let i = 0; i < toWrite.length; i += 1) {
        const [path, blob] = toWrite[i];
        status.progress(`Guardando fotos (${i + 1} de ${toWrite.length})…`);
        await writeFile(root, path, blob);
        written.add(path);
      }
      status.progress("Guardando catálogo…");
      await writeFile(root, SETTINGS_PATH, new Blob([serializeSettings(state.settings)], { type: "application/json" }));
      // La cuenta de pedidos ya descontados se guarda con el stock al que corresponde.
      const ledgerFile = stockLedgerFile(state);
      if (ledgerFile !== null) {
        await writeFile(root, ledgerFile.path, ledgerFile.data);
      }
      await writeFile(root, CATALOG_PATH, new Blob([serializeCatalog(state.products, state.categories, cards.paths, state.popular)], { type: "application/json" }));
    } catch (error) {
      status.finish();
      toast.show(`No se pudo guardar: ${error instanceof Error ? error.message : String(error)}`, { tone: "warning", durationMs: 9000 });
      return;
    }

    const everythingSaved = admin.markSaved(state);
    status.finish();
    const pendingNote = everythingSaved ? "" : " Cambiaste algo mientras se guardaba: guarda otra vez.";
    toast.show(`Guardado en la carpeta: ${pluralize(state.products.length, "producto", "productos")} y ${pluralize(toWrite.length, "foto nueva", "fotos nuevas")}.${pendingNote}`, {
      tone: "success",
      durationMs: 7000,
    });

    await offerCleanup(root, referenced);
  }

  /**
   * Propone borrar las fotos que ya no usa ningún producto.
   * @param {import("../project-folder.js").DirectoryHandle} root
   * @param {Set<string>} referenced
   * @returns {Promise<void>}
   */
  async function offerCleanup(root, referenced) {
    const orphans = (await listFiles(root, IMAGES_DIR)).filter((path) => !referenced.has(path));
    if (orphans.length === 0) {
      return;
    }
    const ok = await confirmAction({
      title: "Fotos que ya no se usan",
      message: `Hay ${pluralize(orphans.length, "archivo de imagen", "archivos de imagen")} en la carpeta que ya no usa ningún producto. ¿Borrarlos para que la tienda pese menos?`,
      confirmLabel: "Borrar fotos sin usar",
      danger: true,
    });
    if (!ok) {
      return;
    }
    let deleted = 0;
    for (const path of orphans) {
      try {
        await deleteFile(root, path);
        deleted += 1;
      } catch {
        // Si un archivo no se puede borrar, se sigue con los demás.
      }
    }
    toast.show(`Se borraron ${pluralize(deleted, "archivo", "archivos")}.`, { tone: "success" });
  }

  /**
   * Descarga un ZIP con el catálogo y todas las fotos nuevas.
   * @returns {Promise<void>}
   */
  async function downloadZip() {
    if (status.isBusy() || !ensureValid(admin) || !(await review.confirmBeforeSaving("Descargar"))) {
      return;
    }
    status.start("Preparando ZIP…");
    const state = admin.store.getState();
    /** @type {Blob} */
    let zip;
    try {
      const cards = await buildShareCards(state.products, new Map(), (done, total) => status.progress(`Tarjetas para compartir: ${done} de ${total}…`));
      const files = pendingFilesIn(referencedFiles(state.products, state.settings, cards.paths.values()));
      const ledgerFile = stockLedgerFile(state);
      zip = await createZip([
        ...files.map(([path, data]) => ({ path, data })),
        ...cards.files,
        { path: SETTINGS_PATH, data: new Blob([serializeSettings(state.settings)]) },
        ...(ledgerFile === null ? [] : [ledgerFile]),
        { path: CATALOG_PATH, data: new Blob([serializeCatalog(state.products, state.categories, cards.paths, state.popular)]) },
      ]);
    } catch (error) {
      status.finish();
      toast.show(`No se pudo preparar el ZIP: ${error instanceof Error ? error.message : String(error)}`, { tone: "warning", durationMs: 9000 });
      return;
    }

    const url = URL.createObjectURL(zip);
    const link = el("a", { attrs: { href: url, download: `nua-catalogo-${new Date().toISOString().slice(0, 10)}.zip` } });
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);

    admin.markSaved(state);
    status.finish();
    toast.show("ZIP descargado. Descomprímelo dentro de la carpeta de la tienda y acepta reemplazar los archivos.", { tone: "success", durationMs: 9000 });
  }

  saveButton.addEventListener("click", () => void save());
  zipButton.addEventListener("click", () => void downloadZip());

  return {
    saveDefault: () => (canWriteFolders() ? save() : downloadZip()),
  };
}
