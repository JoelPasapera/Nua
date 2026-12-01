// @ts-check

/**
 * @file Estadísticas de la tienda, en marcha.
 * Responsabilidad única: reunir las piezas de las estadísticas (el contador,
 * el parte de fallos y los observadores de la tienda) y arrancarlas.
 *
 * js/store-app.js lo carga en un rato libre, con la tienda ya respondiendo:
 * nada de esto hace falta para comprar, así que no debe retrasar el arranque.
 */

import { initAnalytics } from "./analytics.js";
import { createErrorReporter } from "./error-report.js";
import { createVisitCounter } from "./visit-counter.js";

/**
 * @param {import("./error-watch.js").ErrorWatch} errors
 *   El vigía, que lleva mirando desde antes de arrancar la tienda.
 * @param {import("../state/context.js").AppContext | null} ctx
 *   La tienda en marcha, o null si se rompió al arrancar (entonces solo se da parte de los fallos).
 * @returns {void}
 */
export function startUsageStats(errors, ctx) {
  const counter = createVisitCounter();
  errors.deliverTo(createErrorReporter(counter));
  if (ctx !== null) {
    initAnalytics(ctx, counter);
  }
}
