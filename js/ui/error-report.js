// @ts-check

/**
 * @file Parte de fallos de la tienda.
 * Responsabilidad única: de lo que ve el vigía (js/ui/error-watch.js), contar
 * los fallos que son de la tienda, cada uno una vez por página.
 *
 * Qué fallos cuentan y cómo se describen lo decide js/domain/visit-signals.js.
 */

import { describeError, sightingFromReason } from "../domain/visit-signals.js";

/** @typedef {import("./visit-counter.js").VisitCounter} VisitCounter */
/** @typedef {import("./error-watch.js").SeenError} SeenError */

/** Fallos distintos que se cuentan por página: uno que se repite en bucle no llena las estadísticas. */
const MAX_ERRORS_PER_PAGE = 5;

/**
 * Crea quien recibe lo que ve el vigía.
 * @param {VisitCounter} counter
 * @returns {(seen: SeenError) => void}
 */
export function createErrorReporter(counter) {
  /** Fallos ya contados en esta página. */
  /** @type {Set<string>} */
  const counted = new Set();

  return (seen) => {
    if (counted.size >= MAX_ERRORS_PER_PAGE) {
      return;
    }
    const sighting = "reason" in seen ? sightingFromReason(seen.reason) : seen;
    if (sighting === null) {
      return;
    }
    const description = describeError(sighting, location.origin);
    if (description === null || counted.has(description)) {
      return;
    }
    counted.add(description);
    counter.count("error", description);
  };
}
