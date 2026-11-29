// @ts-check

/**
 * @file Deslizador de rango de precio.
 * Responsabilidad única: dejar elegir un precio mínimo y uno máximo arrastrando
 * dos tiradores sobre una misma barra, con un histograma que muestra cuántos
 * productos hay en cada tramo de precio.
 *
 * Se construye con dos <input type="range"> nativos superpuestos: el teclado,
 * los lectores de pantalla y el toque funcionan sin código extra. Trabaja en
 * soles enteros; hacia fuera habla en céntimos, como el resto de la tienda.
 */

import { el } from "../../lib/dom.js";
import { formatMoney } from "../../lib/format.js";

/**
 * @typedef {Object} PriceRangeOptions
 * @property {readonly number[]} prices  Precios de los productos, en céntimos (para el histograma y los límites).
 * @property {(min: number | null, max: number | null) => void} onInput
 *   Se llama al arrastrar. null significa «sin límite» (tirador en el extremo).
 */

/**
 * @typedef {Object} PriceRangeSlider
 * @property {HTMLElement} element
 * @property {(min: number | null, max: number | null) => void} setValue  Céntimos o null; no dispara onInput.
 */

/** Barras del histograma. */
const BUCKETS = 18;

/**
 * Cuenta cuántos precios caen en cada tramo de igual ancho.
 * @param {readonly number[]} soles
 * @param {number} low
 * @param {number} high
 * @param {number} buckets
 * @returns {number[]}
 */
export function histogram(soles, low, high, buckets) {
  const counts = new Array(buckets).fill(0);
  const span = Math.max(1, high - low);
  for (const value of soles) {
    const index = Math.min(buckets - 1, Math.max(0, Math.floor(((value - low) / span) * buckets)));
    counts[index] += 1;
  }
  return counts;
}

/**
 * @param {PriceRangeOptions} options
 * @returns {PriceRangeSlider}
 */
export function createPriceRangeSlider(options) {
  const soles = options.prices.map((cents) => cents / 100);
  const low = soles.length === 0 ? 0 : Math.floor(Math.min(...soles));
  const high = soles.length === 0 ? 100 : Math.ceil(Math.max(...soles));
  const counts = histogram(soles, low, high, BUCKETS);
  const tallest = Math.max(1, ...counts);

  const bars = counts.map((count) =>
    el("span", { className: "price-slider__bar", attrs: { style: `--h: ${(count / tallest).toFixed(3)}` } }),
  );

  /**
   * @param {string} label
   * @param {number} value
   * @returns {HTMLInputElement}
   */
  function thumb(label, value) {
    return el("input", {
      className: "price-slider__input",
      attrs: { type: "range", min: low, max: high, step: 1, value, "aria-label": label },
    });
  }

  const minInput = thumb("Precio mínimo", low);
  const maxInput = thumb("Precio máximo", high);
  const readout = el("output", { className: "price-slider__readout mono", attrs: { "aria-live": "polite" } });

  const element = el("div", { className: "price-slider" }, [
    el("div", { className: "price-slider__chart", attrs: { "aria-hidden": "true" } }, bars),
    el("div", { className: "price-slider__track" }, [
      el("span", { className: "price-slider__fill" }),
      minInput,
      maxInput,
    ]),
    readout,
  ]);

  /** Pinta el tramo elegido, las barras dentro del rango y el texto. */
  function paint() {
    const from = Number(minInput.value);
    const to = Number(maxInput.value);
    const span = Math.max(1, high - low);
    element.style.setProperty("--from", String((from - low) / span));
    element.style.setProperty("--to", String((to - low) / span));

    bars.forEach((bar, index) => {
      const barStart = low + (span * index) / BUCKETS;
      const barEnd = low + (span * (index + 1)) / BUCKETS;
      bar.toggleAttribute("data-in", barEnd > from && barStart < to);
    });

    minInput.setAttribute("aria-valuetext", formatMoney(from * 100));
    maxInput.setAttribute("aria-valuetext", formatMoney(to * 100));
    readout.textContent = from === low && to === high
      ? "Todos los precios"
      : `${formatMoney(from * 100)} – ${formatMoney(to * 100)}`;
  }

  /**
   * Impide que los tiradores se crucen: el que se mueve se detiene en el otro.
   * @param {HTMLInputElement} moved
   */
  function keepOrder(moved) {
    if (Number(minInput.value) > Number(maxInput.value)) {
      if (moved === minInput) {
        minInput.value = maxInput.value;
      } else {
        maxInput.value = minInput.value;
      }
    }
  }

  /** Valor hacia fuera: un tirador en su extremo significa «sin límite». */
  function emit() {
    const from = Number(minInput.value);
    const to = Number(maxInput.value);
    options.onInput(from <= low ? null : from * 100, to >= high ? null : to * 100);
  }

  for (const input of [minInput, maxInput]) {
    input.addEventListener("input", () => {
      keepOrder(input);
      paint();
      emit();
    });
  }

  paint();

  return {
    element,
    setValue(min, max) {
      minInput.value = String(min === null ? low : Math.max(low, Math.min(high, Math.round(min / 100))));
      maxInput.value = String(max === null ? high : Math.max(low, Math.min(high, Math.round(max / 100))));
      keepOrder(maxInput);
      paint();
    },
  };
}
