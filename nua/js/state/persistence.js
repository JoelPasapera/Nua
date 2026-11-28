// @ts-check

/**
 * @file Persistencia automática del estado.
 * Responsabilidad única: guardar en el navegador las partes del estado que deben
 * sobrevivir a una recarga, cada vez que cambian.
 *
 * La consulta del catálogo NO se guarda aquí: vive en la URL (js/state/url-sync.js).
 */

import { writeStored } from "../core/storage.js";
import { STORAGE_KEYS } from "./initial-state.js";

/** @typedef {import("../types.js").AppState} AppState */
/** @typedef {import("../core/store.js").Store<AppState>} AppStore */

/**
 * @param {AppStore} store
 * @returns {void}
 */
export function initPersistence(store) {
  // immediate: false — el estado inicial ya viene de lo guardado.
  const options = { immediate: false };

  store.select((state) => state.cart, (cart) => writeStored(STORAGE_KEYS.cart, cart), options);
  store.select((state) => state.coupon, (coupon) => writeStored(STORAGE_KEYS.coupon, coupon), options);
  store.select((state) => state.favorites, (favorites) => writeStored(STORAGE_KEYS.favorites, favorites), options);
  store.select((state) => state.recent, (recent) => writeStored(STORAGE_KEYS.recent, recent), options);
  store.select((state) => state.view, (view) => writeStored(STORAGE_KEYS.view, view), options);
  store.select((state) => state.theme, (theme) => writeStored(STORAGE_KEYS.theme, theme), options);
}
