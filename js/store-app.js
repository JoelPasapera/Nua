// @ts-check

/**
 * @file La tienda en marcha.
 * Responsabilidad única: construir los servicios (datos, índice, estado,
 * navegación) y arrancar los módulos de interfaz en orden.
 *
 * Lo carga js/main.js justo después del primer pintado de la página (el
 * servidor ya la trae dibujada). El catálogo se lee de data/catalogo.json
 * antes de arrancar la interfaz; js/main.js ya lo ha pedido por adelantado
 * (js/boot/early-data.js).
 */

import { CATALOG_URL, SETTINGS_URL, takeEarlyResponse } from "./boot/early-data.js";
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
import { initSampleCredits } from "./ui/sample-credits.js";
import { initHowToBuy } from "./ui/how-to-buy.js";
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
import { initReorderSection } from "./ui/reorder-section.js";
import { initSharedList } from "./ui/shared-list.js";
import { createCartCommands } from "./ui/cart-commands.js";
import { initDepartmentNav } from "./ui/department-nav.js";
import { initDepartmentShowcase } from "./ui/department-showcase.js";
import { initPopularRow } from "./ui/popular-row.js";
import { initConnectionStatus } from "./ui/connection-status.js";
import { watchErrors } from "./ui/error-watch.js";
import { createIdleQueue } from "./lib/idle-queue.js";
import { registerServiceWorker } from "./core/service-worker.js";
import { showCatalogError, showCatalogLoading } from "./ui/catalog-status.js";

/** @typedef {import("./state/context.js").AppContext} AppContext */
/** @typedef {import("./ui/error-watch.js").ErrorWatch} ErrorWatch */

/**
 * Pone la tienda en marcha.
 * @param {() => void} retry  Vuelve a intentarlo; se ofrece si el catálogo no se pudo descargar.
 * @returns {Promise<AppContext | null>}  null si el catálogo no se pudo descargar.
 */
async function main(retry) {
  // 1. Datos: se descarga el catálogo mientras se muestra un esqueleto de carga.
  showCatalogLoading();
  // Los datos de contacto se piden a la vez que el catálogo; si fallan, se usan los de por defecto.
  const settingsPromise = loadStoreSettings(SETTINGS_URL, takeEarlyResponse(SETTINGS_URL));

  /** @type {import("./data/catalog-loader.js").Catalog} */
  let catalog;
  try {
    catalog = await loadCatalog(CATALOG_URL, takeEarlyResponse(CATALOG_URL));
  } catch (error) {
    showCatalogError(error, retry);
    return null;
  }

  // 2. Servicios de dominio (no dependen del DOM).
  const repository = createCatalogRepository(catalog.products, catalog.categories, catalog.popular);
  const searchIndex = new SearchIndex(repository.products, repository.categoriesById);

  // 3. Estado. Los datos de la tienda (que se pidieron a la vez que el catálogo) traen el máximo
  //    de unidades por línea, con el que se ajusta la lista guardada y se limita lo que se añade.
  const settings = await settingsPromise;
  const maxPerLine = settings.limits.maxPerLine;
  const store = createStore(createInitialState(repository, maxPerLine));
  const actions = createActions(store, repository, maxPerLine);
  const selectors = createSelectors(repository, searchIndex);
  initPersistence(store);

  // 4. Navegación: lee la URL inicial y la mantiene sincronizada.
  const navigator = initUrlSync(store, actions, repository);

  /** @type {AppContext} */
  const ctx = {
    store,
    actions,
    selectors,
    navigator,
    repository,
    searchIndex,
    toast: initToaster(),
    settings,
  };

  // 5. Interfaz.
  const cartDrawer = initCartDrawer(ctx);
  const cartCommands = createCartCommands(ctx, cartDrawer.open);

  initThemeToggle(ctx);
  initDepartmentNav(ctx);
  initPopularRow(ctx);
  initDepartmentShowcase(ctx);
  initHeaderBadges(ctx);
  initSearchBox(ctx);
  initFiltersPanel(ctx);
  initCatalogToolbar(ctx);
  initProductGrid(ctx, cartCommands);
  initPagination(ctx);
  initProductDialog(ctx, cartCommands);
  initRecentList(ctx);
  initReorderSection(ctx, cartDrawer.open);
  initInternalLinks();
  initFooterCategories(ctx);
  initSampleCredits(ctx);
  initHowToBuy(ctx);
  initPageMeta(ctx);

  initConnectionStatus(ctx);
  // Si se vuelve de Mercado Pago, confirma el pago y muestra el resultado.
  initPaymentResult(ctx, cartDrawer.open);
  // Si se entró con un enlace de lista compartida, enseña qué trae y pregunta qué hacer con ella.
  initSharedList(ctx, cartDrawer.open);

  document.documentElement.dataset.ready = "true";
  return ctx;
}

/**
 * Carga las estadísticas de uso en un rato libre: no hacen falta para comprar
 * y no deben competir con el arranque.
 * @param {ErrorWatch} errors
 * @param {AppContext | null} ctx  null si la tienda se rompió al arrancar.
 * @returns {void}
 */
function startUsageStatsWhenIdle(errors, ctx) {
  createIdleQueue().push(() => {
    void import("./ui/usage-stats.js")
      .then((stats) => {
        stats.startUsageStats(errors, ctx);
      })
      .catch(() => {
        // Sin red para traer este módulo: la tienda funciona igual, solo que esta visita no se cuenta.
      });
  });
}

/**
 * Arranca la tienda y, con ella ya en marcha, sus estadísticas.
 * @param {ErrorWatch} errors
 * @returns {void}
 */
function launch(errors) {
  main(() => launch(errors)).then(
    (ctx) => {
      if (ctx !== null) {
        startUsageStatsWhenIdle(errors, ctx);
      }
    },
    (error) => {
      // La tienda se rompió al arrancar: que quede a la vista y que conste.
      console.error(error);
      errors.note(error);
      startUsageStatsWhenIdle(errors, null);
    },
  );
}

/**
 * Arranca la tienda. Se llama una sola vez, desde js/main.js.
 * @returns {void}
 */
export function startStore() {
  registerServiceWorker();
  // El vigía de fallos va primero: así ve también lo que se rompa al arrancar.
  launch(watchErrors());
}
