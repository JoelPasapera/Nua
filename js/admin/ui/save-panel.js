// @ts-check

/**
 * @file Guardado del catálogo.
 * Responsabilidad única: validar, y luego escribir el catálogo y las fotos
 * nuevas en la carpeta del proyecto (Chrome/Edge) o descargarlos en un ZIP.
 * También avisa de los cambios sin guardar.
 *
 * Orden de escritura: primero las fotos y al final data/catalogo.json, para que
 * el catálogo nunca apunte a una foto que aún no existe.
 */

import { el, requireElement, replaceChildren } from "../../lib/dom.js";
import { pluralize } from "../../lib/format.js";
import { referencedImages, serializeCatalog, validateCatalog } from "../catalog-serializer.js";
import { pendingFilesIn } from "../image-store.js";
import { canWriteFolders, deleteFile, getProjectFolder, listFiles, rememberedFolderName, writeFile } from "../project-folder.js";
import { createZip } from "../zip-writer.js";
import { confirmAction } from "./confirm-dialog.js";

/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../../ui/toast.js").Toaster} Toaster */
/** @typedef {import("../catalog-serializer.js").ValidationIssue} ValidationIssue */

const CATALOG_PATH = "data/catalogo.json";
const IMAGES_DIR = "assets/productos";

const TIME = new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit" });

/**
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @returns {void}
 */
export function initSavePanel(admin, toast) {
  const status = requireElement("[data-save-status]", HTMLElement);
  const saveButton = requireElement("[data-save-folder]", HTMLButtonElement);
  const zipButton = requireElement("[data-save-zip]", HTMLButtonElement);
  const folderInfo = requireElement("[data-folder-info]", HTMLElement);

  /** Rutas ya escritas en la carpeta en esta sesión (no se reescriben). */
  /** @type {Set<string>} */
  const written = new Set();
  let busy = false;

  if (!canWriteFolders()) {
    // Firefox y Safari: el ZIP pasa a ser la acción principal.
    saveButton.hidden = true;
    zipButton.className = "button";
    folderInfo.textContent = "Tu navegador no permite guardar directo en una carpeta: descarga el ZIP y descomprímelo dentro de la carpeta de la tienda.";
  } else {
    void rememberedFolderName().then((name) => renderFolderInfo(name));
  }

  /** @param {string | null} name */
  function renderFolderInfo(name) {
    const change = el("button", {
      className: "link-button",
      text: name === null ? "Elegir carpeta" : "Cambiar",
      attrs: { type: "button" },
      on: { click: () => void save({ forceChoose: true }) },
    });
    replaceChildren(folderInfo, name === null
      ? ["Al guardar por primera vez, elige la carpeta de la tienda. ", change]
      : ["Carpeta: ", el("strong", { text: name }), " · ", change]);
  }

  /** @param {string} text */
  function setBusy(text) {
    busy = text !== "";
    saveButton.disabled = busy;
    zipButton.disabled = busy;
    if (busy) {
      status.textContent = text;
    } else {
      renderStatus();
    }
  }

  function renderStatus() {
    const state = admin.store.getState();
    status.dataset.state = state.dirty ? "dirty" : "clean";
    if (state.dirty) {
      status.textContent = "Cambios sin guardar";
    } else if (state.savedAt !== null) {
      status.textContent = `Guardado a las ${TIME.format(new Date(state.savedAt))}`;
    } else {
      status.textContent = "Sin cambios";
    }
  }

  /**
   * Muestra los problemas que impiden guardar y lleva al primer producto.
   * @param {ValidationIssue[]} issues
   */
  function showIssues(issues) {
    const dialog = el("dialog", { className: "dialog admin-confirm", attrs: { "aria-labelledby": "issues-title" } }, [
      el("form", { className: "admin-confirm__body", attrs: { method: "dialog" } }, [
        el("h2", { className: "admin-confirm__title", text: "Antes de guardar, completa esto", attrs: { id: "issues-title" } }),
        el("ul", { className: "issues" }, issues.slice(0, 12).map((issue) =>
          el("li", {}, [
            el("button", {
              className: "issues__link",
              attrs: { type: "submit", value: issue.productId },
            }, [el("strong", { text: issue.productName }), `: ${issue.message}`]),
          ]),
        )),
        issues.length > 12 ? el("p", { text: `Y ${issues.length - 12} más.` }) : null,
        el("div", { className: "admin-confirm__actions" }, [
          el("button", { className: "button", text: "Entendido", attrs: { type: "submit", value: "" } }),
        ]),
      ]),
    ]);
    dialog.addEventListener("close", () => {
      const target = dialog.returnValue === "" ? issues[0].productId : dialog.returnValue;
      admin.select(target);
      dialog.remove();
    });
    document.body.appendChild(dialog);
    dialog.showModal();
  }

  /**
   * Comprueba que se puede guardar.
   * @returns {boolean}
   */
  function validate() {
    const state = admin.store.getState();
    const issues = validateCatalog(state.products, state.categories);
    if (issues.length > 0) {
      showIssues(issues);
      return false;
    }
    return true;
  }

  /**
   * Guarda en la carpeta del proyecto.
   * @param {{ forceChoose?: boolean }} [options]
   */
  async function save(options = {}) {
    if (busy || !validate()) {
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
    const referenced = referencedImages(state.products);
    const toWrite = pendingFilesIn(referenced).filter(([path]) => !written.has(path));

    try {
      for (let i = 0; i < toWrite.length; i += 1) {
        const [path, blob] = toWrite[i];
        setBusy(`Guardando fotos (${i + 1} de ${toWrite.length})…`);
        await writeFile(root, path, blob);
        written.add(path);
      }
      setBusy("Guardando catálogo…");
      await writeFile(root, CATALOG_PATH, new Blob([serializeCatalog(state.products, state.categories)], { type: "application/json" }));
    } catch (error) {
      setBusy("");
      toast.show(`No se pudo guardar: ${error instanceof Error ? error.message : String(error)}`, { tone: "warning", durationMs: 9000 });
      return;
    }

    admin.markSaved();
    setBusy("");
    toast.show(`Guardado: ${pluralize(state.products.length, "producto", "productos")} y ${pluralize(toWrite.length, "foto nueva", "fotos nuevas")}. Recarga la tienda para verlo.`, {
      tone: "success",
      durationMs: 7000,
      action: { label: "Abrir tienda", onClick: () => window.open("index.html", "_blank", "noopener") },
    });

    await offerCleanup(root, referenced);
  }

  /**
   * Propone borrar las fotos que ya no usa ningún producto.
   * @param {import("../project-folder.js").DirectoryHandle} root
   * @param {Set<string>} referenced
   */
  async function offerCleanup(root, referenced) {
    const orphans = (await listFiles(root, IMAGES_DIR)).filter((path) => !referenced.has(path));
    if (orphans.length === 0) {
      return;
    }
    const ok = await confirmAction({
      title: "Fotos que ya no se usan",
      message: `Hay ${pluralize(orphans.length, "archivo de imagen", "archivos de imagen")} en la carpeta que ya no usa ningún producto (de productos borrados o fotos que quitaste). ¿Borrarlos para que la tienda pese menos?`,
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

  /** Descarga un ZIP con el catálogo y todas las fotos nuevas. */
  async function downloadZip() {
    if (busy || !validate()) {
      return;
    }
    setBusy("Preparando ZIP…");
    const state = admin.store.getState();
    const files = pendingFilesIn(referencedImages(state.products));
    const zip = await createZip([
      ...files.map(([path, data]) => ({ path, data })),
      { path: CATALOG_PATH, data: new Blob([serializeCatalog(state.products, state.categories)]) },
    ]);

    const url = URL.createObjectURL(zip);
    const link = el("a", { attrs: { href: url, download: `nua-catalogo-${new Date().toISOString().slice(0, 10)}.zip` } });
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);

    admin.markSaved();
    setBusy("");
    toast.show("ZIP descargado. Descomprímelo dentro de la carpeta de la tienda y acepta reemplazar los archivos.", { tone: "success", durationMs: 9000 });
  }

  saveButton.addEventListener("click", () => void save());
  zipButton.addEventListener("click", () => void downloadZip());

  // Ctrl/Cmd + S guarda.
  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      if (canWriteFolders()) {
        void save();
      } else {
        void downloadZip();
      }
    }
  });

  // Aviso del navegador si se intenta cerrar con cambios sin guardar.
  window.addEventListener("beforeunload", (event) => {
    if (admin.store.getState().dirty) {
      event.preventDefault();
    }
  });

  admin.store.select((state) => ({ dirty: state.dirty, savedAt: state.savedAt }), () => {
    if (!busy) {
      renderStatus();
    }
  }, { shallow: true });
}
