// @ts-check

/**
 * @file Persistencia automática del estado.
 * Responsabilidad única: guardar en el navegador las partes del estado que deben
 * sobrevivir a una recarga, cada vez que cambian.
 *
 * La consulta del catálogo NO se guarda aquí: vive en la URL (js/state/url-sync.js).
 * El código del pedido en curso tampoco: lo lleva js/data/order-session.js, y
 * aquí solo se le avisa cuando la lista queda vacía.
 */

import { writeStored } from "../core/storage.js";
import { retireSentList } from "../data/order-session.js";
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
  store.select((state) => state.favorites, (favorites) => writeStored(STORAGE_KEYS.favorites, favorites), options);
  store.select((state) => state.recent, (recent) => writeStored(STORAGE_KEYS.recent, recent), options);
  store.select((state) => state.pastOrders, (pastOrders) => writeStored(STORAGE_KEYS.pastOrders, pastOrders), options);
  store.select((state) => state.view, (view) => writeStored(STORAGE_KEYS.view, view), options);
  store.select((state) => state.theme, (theme) => writeStored(STORAGE_KEYS.theme, theme), options);

  // Una lista ya enviada que se vacía es un pedido terminado: su código no se reutiliza.
  // Se comprueba también al arrancar, por si la lista guardada quedó vacía al cargarla.
  store.select((state) => state.cart.length === 0, (isEmpty) => {
    if (isEmpty) {
      retireSentList();
    }
  });
}
