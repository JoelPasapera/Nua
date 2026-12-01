// @ts-check

/**
 * @file Lista con barras del panel.
 * Responsabilidad única: mostrar unas pocas cantidades con nombre (los pasos
 * hasta el pedido, los productos más vistos) como filas con una barra
 * horizontal y su cifra en la punta.
 *
 * Es HTML corriente: el nombre y la cifra de cada fila son texto, así que se
 * leen sin necesidad del globo.
 */

import { el } from "../../../lib/dom.js";
import { createChartTooltip } from "./chart-tooltip.js";
import { createMarkExplorer } from "./mark-explorer.js";

/** @typedef {import("../../stats/stats-view.js").BarRow} BarRow */

/**
 * @typedef {Object} BarListOptions
 * @property {string} title           "Productos más vistos".
 * @property {readonly BarRow[]} rows
 * @property {string} empty           Qué decir si no hay filas.
 * @property {HTMLElement} scope      El diálogo que contiene la lista.
 * @property {AbortSignal} signal     Al abortarse (se cierra o se redibuja el informe), la lista deja de escuchar.
 */

/** Contador para dar a cada lista identificadores propios. */
let listCount = 0;

/**
 * Crea la lista.
 * @param {BarListOptions} options
 * @returns {HTMLElement}
 */
export function createBarList(options) {
  listCount += 1;
  const hintId = `bar-list-hint-${listCount}`;
  const title = el("h3", { className: "chart__title", text: options.title });

  if (options.rows.length === 0) {
    return el("section", { className: "chart" }, [title, el("p", { className: "chart__empty", text: options.empty })]);
  }

  /** @type {import("./mark-explorer.js").ExplorableMark[]} */
  const marks = [];
  const items = options.rows.map((row) => {
    const bar = el("span", {
      className: row.value === 0 ? "bar-list__bar bar-list__bar--none" : "bar-list__bar",
      styles: { "--share": String(row.share) },
    });
    const item = el("li", { className: "bar-list__row" }, [
      el("span", { className: "bar-list__label", text: row.label }),
      el("span", { className: "bar-list__plot" }, [
        bar,
        el("span", { className: "bar-list__value", text: row.valueText }),
      ]),
    ]);
    // La fila entera responde al puntero; el globo se coloca sobre la barra.
    marks.push({ hit: item, anchor: bar, value: row.tip, label: row.label });
    return item;
  });

  const list = el("div", {
    className: "bar-list",
    attrs: { tabindex: 0, role: "group", "aria-label": options.title, "aria-describedby": hintId },
  }, [el("ol", { className: "bar-list__rows" }, items)]);
  const live = el("p", { className: "visually-hidden", attrs: { "aria-live": "polite" } });

  const explorer = createMarkExplorer({
    host: list,
    tooltip: createChartTooltip(list),
    live,
    direction: "vertical",
    scope: options.scope,
    signal: options.signal,
  });
  explorer.setMarks(marks);

  return el("section", { className: "chart" }, [
    title,
    list,
    el("p", { className: "visually-hidden", text: "Con las flechas arriba y abajo se recorren las filas.", attrs: { id: hintId } }),
    live,
  ]);
}
