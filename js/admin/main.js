// @ts-check

/**
 * @file Punto de entrada del panel de administración.
 * Responsabilidad única: cargar el catálogo actual, crear el estado del panel y
 * arrancar sus módulos de interfaz.
 */

import { loadCatalog } from "../data/catalog-loader.js";
import { initToaster } from "../ui/toast.js";
import { createAdminState } from "./admin-state.js";
import { initProductList } from "./ui/product-list.js";
import { initProductForm } from "./ui/product-form.js";
import { initSavePanel } from "./ui/save-panel.js";
import { requireElement } from "../lib/dom.js";

const CATALOG_URL = "data/catalogo.json";

/**
 * @returns {Promise<void>}
 */
async function main() {
  const toast = initToaster();

  /** @type {import("../data/catalog-loader.js").Catalog} */
  let catalog;
  try {
    // no-store: el panel siempre debe editar la última versión guardada.
    catalog = await loadCatalog(`${CATALOG_URL}?t=${Date.now()}`);
  } catch (error) {
    const editor = requireElement("[data-editor]", HTMLElement);
    const isFile = location.protocol === "file:";
    editor.textContent = isFile
      ? "Abre el panel desde un servidor local (por ejemplo, npm start) para que pueda leer el catálogo."
      : `No se pudo cargar el catálogo: ${error instanceof Error ? error.message : String(error)}`;
    return;
  }

  const admin = createAdminState(catalog);
  initProductList(admin, toast);
  initProductForm(admin, toast);
  initSavePanel(admin, toast);
  document.documentElement.dataset.ready = "true";
}

void main();
