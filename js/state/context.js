// @ts-check

/**
 * @file Contexto de la aplicación.
 * Responsabilidad única: declarar el conjunto de servicios que reciben los
 * módulos de interfaz. Se construye una vez en js/store-app.js y se pasa por
 * parámetro (inyección de dependencias), sin variables globales.
 */

/**
 * @typedef {Object} AppContext
 * @property {import("../core/store.js").Store<import("../types.js").AppState>} store
 * @property {import("./actions.js").Actions} actions
 * @property {import("./selectors.js").Selectors} selectors
 * @property {import("./url-sync.js").Navigator} navigator
 * @property {import("../domain/catalog-repository.js").CatalogRepository} repository
 * @property {import("../domain/search-index.js").SearchIndex} searchIndex
 * @property {import("../ui/toast.js").Toaster} toast
 * @property {import("../data/store-settings.js").StoreSettings} settings  WhatsApp y Yape de la tienda.
 */

export {};
