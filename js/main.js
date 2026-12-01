// @ts-check

/**
 * @file Punto de entrada de la tienda.
 * Responsabilidad única: arrancar la tienda en dos tiempos. Primero deja que
 * la página se pinte (el servidor ya la trae dibujada); justo después pide de
 * una vez todos sus módulos y la pone en marcha (js/store-app.js).
 *
 * Este archivo y los tres que importa son lo único que se descarga antes del
 * primer pintado: por eso son diminutos.
 */

import { requestStoreData } from "./boot/early-data.js";
import { afterFirstPaint, preloadModules } from "./boot/staged-start.js";
import { STORE_MODULES } from "./boot/store-modules.js";

// Lo primero: el catálogo y los datos de la tienda empiezan a viajar mientras
// la página se pinta, y estarán aquí cuando la tienda arranque y los pida.
requestStoreData();

afterFirstPaint(() => {
  preloadModules(STORE_MODULES);
  // La misma ruta que STORE_ENTRY (js/boot/store-modules.js); una prueba comprueba que coinciden.
  import("./store-app.js")
    .then((app) => {
      app.startStore();
    })
    .catch((error) => {
      // La tienda no arrancó: se deja constancia (anónima) para que el dueño se entere.
      void import("./boot/start-failure.js").then((failure) => {
        failure.reportStartFailure(error);
      });
    });
});
