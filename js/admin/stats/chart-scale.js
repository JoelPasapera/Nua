// @ts-check

/**
 * @file Escalas de los gráficos del panel.
 * Responsabilidad única: las cuentas que hacen falta para dibujar un gráfico
 * de barras legible: hasta dónde llega el eje, qué marcas lleva y cuántas
 * etiquetas caben bajo las barras. Funciones puras: se prueban en Node.
 */

import { formatCount } from "../../lib/format.js";

/**
 * Eje de un gráfico de cuentas (visitas, pedidos…): de 0 a un máximo redondo.
 * @typedef {Object} CountAxis
 * @property {number} max       Valor más alto del eje (igual o mayor que el dato más alto).
 * @property {number[]} ticks   Marcas, de 0 a `max`.
 */

/** Pasos «redondos» entre marcas; después se repiten multiplicados por diez. */
const ROUND_STEPS = [1, 2, 5];

/**
 * Calcula el eje para un dato máximo. Las marcas son siempre enteras (no
 * existe «media visita») y redondas (0, 10, 20…), y son pocas: el eje acompaña
 * a las barras, no compite con ellas.
 * @param {number} highest  El valor más alto de los datos.
 * @param {number} [mostTicks]  Marcas como mucho, sin contar el 0.
 * @returns {CountAxis}
 */
export function countAxis(highest, mostTicks = 4) {
  const top = Math.max(1, Math.ceil(highest));
  let magnitude = 1;
  for (;;) {
    for (const round of ROUND_STEPS) {
      const step = round * magnitude;
      const intervals = Math.ceil(top / step);
      if (intervals <= mostTicks) {
        /** @type {number[]} */
        const ticks = [];
        for (let index = 0; index <= intervals; index += 1) {
          ticks.push(index * step);
        }
        return { max: intervals * step, ticks };
      }
    }
    magnitude *= 10;
  }
}

/**
 * Texto de una marca del eje: entera hasta 9,999; a partir de un eje que
 * llega a 10,000, abreviada («10 mil»). Un mismo eje usa un solo estilo.
 * @param {number} value
 * @param {number} axisMax
 * @returns {string}
 */
export function axisLabel(value, axisMax) {
  if (axisMax < 10000 || value === 0) {
    return formatCount(value);
  }
  return `${formatCount(value / 1000)} mil`;
}

/**
 * Cada cuántas barras cabe una etiqueta sin pisar a la siguiente.
 * @param {number} bandWidth   Ancho que le toca a cada barra (px).
 * @param {number} labelWidth  Ancho de la etiqueta más larga (px).
 * @returns {number}  1 = todas; 2 = una sí y una no…
 */
export function labelEvery(bandWidth, labelWidth) {
  /** Aire mínimo entre dos etiquetas vecinas. */
  const gap = 10;
  return Math.max(1, Math.ceil((labelWidth + gap) / Math.max(1, bandWidth)));
}

/**
 * ¿Lleva etiqueta esta barra? Se cuenta desde el final, para que la última
 * (hoy, o la semana en curso) la lleve siempre.
 * @param {number} index  Posición de la barra.
 * @param {number} count  Barras en total.
 * @param {number} every  Resultado de labelEvery().
 * @returns {boolean}
 */
export function isLabeled(index, count, every) {
  return (count - 1 - index) % every === 0;
}

/**
 * Barras que llevan su valor escrito encima: la más alta y la última. Poner
 * el número en todas llena el gráfico de cifras que nadie lee; las demás se
 * leen con el eje, al pasar por encima o en la tabla.
 * @param {readonly number[]} values
 * @returns {Set<number>}  Posiciones.
 */
export function directlyLabeled(values) {
  /** @type {Set<number>} */
  const labeled = new Set();
  if (values.length === 0) {
    return labeled;
  }
  let peak = 0;
  values.forEach((value, index) => {
    // >= : si el máximo se repite, se marca el más reciente.
    if (value >= values[peak]) {
      peak = index;
    }
  });
  if (values[peak] > 0) {
    labeled.add(peak);
  }
  const last = values.length - 1;
  if (values[last] > 0) {
    labeled.add(last);
  }
  return labeled;
}
