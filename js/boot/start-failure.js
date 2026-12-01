// @ts-check

/**
 * @file Aviso de que la tienda no arrancó.
 * Responsabilidad única: si el código de la tienda no llega a ponerse en
 * marcha (un navegador que no lo entiende, un módulo roto), contarlo como
 * fallo para que el dueño lo vea en sus estadísticas. Sin esto, ese cliente
 * vería la tienda dibujada pero sin poder usarla, y nadie se enteraría.
 *
 * js/main.js lo carga solo cuando hace falta.
 */

import { describeStartFailure } from "../domain/visit-signals.js";
import { createVisitCounter } from "../ui/visit-counter.js";

/**
 * @param {unknown} error  Lo que rechazó la carga de la tienda.
 * @returns {void}
 */
export function reportStartFailure(error) {
  const description = describeStartFailure(error);
  if (description === null) {
    return;
  }
  const counter = createVisitCounter();
  counter.count("error", description);
  counter.flush();
}
