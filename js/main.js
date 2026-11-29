// @ts-check

/**
 * @file Punto de entrada de la tienda.
 * Responsabilidad única: construir los servicios (datos, índice, estado,
 * navegación) y arrancar los módulos de interfaz en orden.
 *
 * Un <script type="module"> se ejecuta cuando el HTML ya está analizado, así que
 * no hace falta esperar a DOMContentLoaded. El catálogo se carga desde
 * data/catalogo.json antes de arrancar la interfaz.
 */

import { loadCatalog } from "./data/catalog-loader.js";
import { loadStoreSettings } from "./data/store-settings.js";
import { createStore } from "./core/store.js";
import { createCatalogRepository } from "./domain/catalog-repository.js";
import { SearchIndex } from "./domain/search-index.js";
import { createInitialState } from "./state/initial-state.js";
import { createActions } from "./state/actions.js";
import { createSelectors } from "./state/selectors.js";
import { initPersistence } from "./state/persistence.js";
import { initUrlSync } from "./state/url-sync.js";
import { initInternalLinks } from "./ui/internal-links.js";
import { initFooterCategories } from "./ui/footer-categories.js";
import { initPageMeta } from "./ui/page-meta.js";
import { initToaster } from "./ui/toast.js";
import { initThemeToggle } from "./ui/theme-toggle.js";
import { initHeaderBadges } from "./ui/header-badges.js";
import { initSearchBox } from "./ui/search-box.js";
import { initFiltersPanel } from "./ui/filters-panel.js";
import { initCatalogToolbar } from "./ui/catalog-toolbar.js";
import { initProductGrid } from "./ui/product-grid.js";
import { initPagination } from "./ui/pagination.js";
import { initProductDialog } from "./ui/product-dialog.js";
import { initCartDrawer } from "./ui/cart-drawer.js";
import { initPaymentResult } from "./ui/payment-result.js";
import { initRecentList } from "./ui/recent-list.js";
import { createCartCommands } from "./ui/cart-commands.js";
import { initDepartmentNav } from "./ui/department-nav.js";
import { initDepartmentShowcase } from "./ui/department-showcase.js";
import { initConnectionStatus } from "./ui/connection-status.js";
import { registerServiceWorker } from "./core/service-worker.js";
import { showCatalogError, showCatalogLoading } from "./ui/catalog-status.js";

/** Ruta del catálogo, relativa a index.html. Para usar una API, cambia esta URL. */
const CATALOG_URL = "data/catalogo.json";

/** WhatsApp y Yape de la tienda; se editan desde el panel. */
const SETTINGS_URL = "data/tienda.json";

/**
 * @returns {Promise<void>}
 */
async function main() {
  // 1. Datos: se descarga el catálogo mientras se muestra un esqueleto de carga.
  showCatalogLoading();
  // Los datos de contacto se piden a la vez que el catálogo; si fallan, se usan los de por defecto.
  const settingsPromise = loadStoreSettings(SETTINGS_URL);

  /** @type {import("./data/catalog-loader.js").Catalog} */
  let catalog;
  try {
    catalog = await loadCatalog(CATALOG_URL);
  } catch (error) {
    showCatalogError(error, () => {
      registerServiceWorker();
void main();
    });
    return;
  }

  // 2. Servicios de dominio (no dependen del DOM).
  const repository = createCatalogRepository(catalog.products, catalog.categories);
  const searchIndex = new SearchIndex(repository.products, repository.categoriesById);

  // 3. Estado.
  const store = createStore(createInitialState(repository));
  const actions = createActions(store, repository);
  const selectors = createSelectors(repository, searchIndex);
  initPersistence(store);

  // 4. Navegación: lee la URL inicial y la mantiene sincronizada.
  const navigator = initUrlSync(store, actions, repository);

  /** @type {import("./state/context.js").AppContext} */
  const ctx = {
    store,
    actions,
    selectors,
    navigator,
    repository,
    searchIndex,
    toast: initToaster(),
    settings: await settingsPromise,
  };

  // 5. Interfaz.
  const cartDrawer = initCartDrawer(ctx);
  const cartCommands = createCartCommands(ctx, cartDrawer.open);

  initThemeToggle(ctx);
  initDepartmentNav(ctx);
  initDepartmentShowcase(ctx);
  initHeaderBadges(ctx);
  initSearchBox(ctx);
  initFiltersPanel(ctx);
  initCatalogToolbar(ctx);
  initProductGrid(ctx, cartCommands);
  initPagination(ctx);
  initProductDialog(ctx, cartCommands);
  initRecentList(ctx);
  initInternalLinks();
  initFooterCategories(ctx);
  initPageMeta(ctx);

  initConnectionStatus(ctx);
  // Si se vuelve de Mercado Pago, confirma el pago y muestra el resultado.
  initPaymentResult(ctx, cartDrawer.open);

  document.documentElement.dataset.ready = "true";
}

registerServiceWorker();
void main();
