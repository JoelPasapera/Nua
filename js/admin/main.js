// @ts-check

/**
 * @file Punto de entrada del panel de administración.
 * Responsabilidad única: cargar el catálogo actual, crear el estado del panel y
 * arrancar sus módulos de interfaz.
 */

import { initToaster } from "../ui/toast.js";
import { createAdminState } from "./admin-state.js";
import { loadEditableCatalog } from "./catalog-source.js";
import { initProductList } from "./ui/product-list.js";
import { initProductForm } from "./ui/product-form.js";
import { createSaveStatus } from "./ui/save-status.js";
import { initGitHubPublish } from "./ui/github-publish.js";
import { initSavePanel } from "./ui/save-panel.js";
import { initSaveShortcuts } from "./ui/save-shortcuts.js";
import { initStoreSettings } from "./ui/store-settings-dialog.js";
import { initCatalogExport } from "./ui/catalog-export-dialog.js";
import { initBulkPrices } from "./ui/bulk-dialog.js";
import { initImportExport } from "./ui/import-dialog.js";
import { initPhotoBatch } from "./ui/photo-batch-dialog.js";
import { initCategoriesEditor } from "./ui/categories-dialog.js";
import { initTour } from "./ui/tour.js";
import { initComplaints } from "./ui/complaints-dialog.js";
import { initOrders } from "./ui/orders-dialog.js";
import { initStats } from "./ui/stats-dialog.js";
import { initCatalogReview } from "./ui/review-dialog.js";
import { initProductNotes } from "./ui/product-notes.js";
import { initImageFallback } from "./ui/image-fallback.js";
import { initPinnedHeights } from "./ui/pinned-heights.js";
import { setRemoteImageSource } from "./media/image-loader.js";
import { requireElement } from "../lib/dom.js";

/**
 * @returns {Promise<void>}
 */
async function main() {
  const toast = initToaster();
  // Antes que nada: la barra lateral se ancla con esta medida.
  initPinnedHeights();

  /** @type {import("./catalog-source.js").LoadedCatalog} */
  let loaded;
  try {
    loaded = await loadEditableCatalog();
  } catch (error) {
    const editor = requireElement("[data-editor]", HTMLElement);
    const isFile = location.protocol === "file:";
    editor.textContent = isFile
      ? "Abre el panel desde un servidor local (por ejemplo, npm start) o desde tu sitio publicado para que pueda leer el catálogo."
      : `No se pudo cargar el catálogo: ${error instanceof Error ? error.message : String(error)}`;
    return;
  }

  // Antes de pintar la lista, para que las fotos recién publicadas no salgan rotas.
  initImageFallback(loaded.client);
  // Las tarjetas para compartir y el catálogo PDF dibujan fotos que quizá el sitio aún no despliega.
  setRemoteImageSource(loaded.client);

  const admin = createAdminState(loaded.catalog, loaded.settings, loaded.stockLedger);
  const productList = initProductList(admin, toast);
  initProductForm(admin, toast);
  const storeSettings = initStoreSettings(admin, toast);
  initCatalogExport(admin, toast);
  initBulkPrices(admin, toast);
  initImportExport(admin, toast);
  initPhotoBatch(admin, toast);
  initCategoriesEditor(admin, toast);
  initComplaints(admin, toast);
  initOrders(admin, toast);
  initStats(admin);

  // Lo que conviene revisar: se consulta desde la lista, sale en cada producto y se repasa antes de guardar.
  const review = initCatalogReview(admin, { selectSamples: productList.selectSamples, openStoreSettings: storeSettings.open });
  initProductNotes(admin, toast, review);

  const status = createSaveStatus(admin);
  const github = initGitHubPublish(admin, toast, status, { catalogSha: loaded.catalogSha, client: loaded.client }, review);
  const local = initSavePanel(admin, toast, status, review);

  // Ctrl + S publica si hay conexión con GitHub; si no, guarda en carpeta o ZIP.
  initSaveShortcuts(admin, () => (github.isConnected() ? github.publish() : local.saveDefault()));

  if (loaded.warning !== null) {
    toast.show(loaded.warning, { tone: "warning", durationMs: 12000 });
  }
  document.documentElement.dataset.ready = "true";

  // Al final, con el panel ya pintado: el tutorial señala sus partes.
  initTour();
}

void main();
