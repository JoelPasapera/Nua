// @ts-check

/**
 * @file Globo de los gráficos.
 * Responsabilidad única: mostrar, junto a la marca que se señala, su valor y
 * su nombre.
 *
 * El globo acompaña, no esconde nada: todo lo que dice está también escrito en
 * el gráfico o en su tabla. El texto entra siempre por textContent (los
 * nombres vienen del catálogo y de lo que la gente busca).
 */

import { el } from "../../../lib/dom.js";

/**
 * @typedef {Object} ChartTooltip
 * @property {HTMLElement} element
 * @property {(anchor: DOMRect, value: string, label: string) => void} show
 *   Lo coloca sobre `anchor` (el rectángulo de la marca en pantalla).
 * @property {() => void} hide
 */

/** Separación entre la marca y el globo (px). */
const GAP = 8;

/**
 * Dónde va el globo, en coordenadas del gráfico.
 *
 * Encima de la marca y centrado con ella, sin salirse por los lados. Si
 * encima no cabe (la columna más alta llega casi hasta arriba), al lado de la
 * marca, a la altura de su punta: debajo taparía el eje y sus etiquetas.
 * @param {{ left: number, right: number, top: number }} mark  La marca, respecto del gráfico.
 * @param {{ width: number, height: number }} tip              Tamaño del globo.
 * @param {number} hostWidth                                   Ancho del gráfico.
 * @returns {{ left: number, top: number }}
 */
export function placeTooltip(mark, tip, hostWidth) {
  const above = mark.top - tip.height - GAP;
  if (above >= 0) {
    const centered = (mark.left + mark.right) / 2 - tip.width / 2;
    return { left: Math.max(0, Math.min(centered, hostWidth - tip.width)), top: above };
  }
  const fitsOnTheRight = mark.right + GAP + tip.width <= hostWidth;
  const left = fitsOnTheRight ? mark.right + GAP : Math.max(0, mark.left - GAP - tip.width);
  return { left, top: Math.max(0, mark.top) };
}

/**
 * Crea el globo de un gráfico.
 * @param {HTMLElement} host  Contenedor del gráfico (con position: relative); el globo se añade dentro.
 * @returns {ChartTooltip}
 */
export function createChartTooltip(host) {
  // Primero el valor, destacado; el nombre, debajo y más discreto: quien
  // señala una barra ya sabe cuál es y lo que busca es la cifra.
  const value = el("strong", { className: "chart-tip__value" });
  const label = el("span", { className: "chart-tip__label" });
  const element = el("div", { className: "chart-tip", attrs: { hidden: true } }, [value, label]);
  host.appendChild(element);

  return {
    element,
    show(anchor, valueText, labelText) {
      value.textContent = valueText;
      label.textContent = labelText;
      element.hidden = false;

      const frame = host.getBoundingClientRect();
      const width = element.offsetWidth;
      const height = element.offsetHeight;
      const place = placeTooltip(
        { left: anchor.left - frame.left, right: anchor.right - frame.left, top: anchor.top - frame.top },
        { width, height },
        frame.width,
      );
      element.style.setProperty("left", `${Math.round(place.left)}px`);
      element.style.setProperty("top", `${Math.round(place.top)}px`);
    },
    hide() {
      element.hidden = true;
    },
  };
}
