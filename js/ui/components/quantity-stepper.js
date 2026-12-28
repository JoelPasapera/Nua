// @ts-check

/**
 * @file Selector de cantidad (− número +).
 * Responsabilidad única: elegir un entero entre un mínimo y un máximo.
 * Usa un <input type="number"> real, así que funciona con teclado (flechas) y
 * con lectores de pantalla sin trabajo extra.
 */

import { el } from "../../lib/dom.js";

/**
 * @typedef {Object} StepperOptions
 * @property {number} value
 * @property {number} min
 * @property {number} max
 * @property {string} label             Nombre accesible del campo.
 * @property {string} [of]              De qué es la cantidad («Hidratación»). Con varios selectores en la misma
 *   pantalla, sus botones se nombran con él: «Añadir una unidad de Hidratación».
 * @property {(value: number) => void} onChange
 */

/**
 * @typedef {Object} Stepper
 * @property {HTMLElement} element
 * @property {() => number} getValue
 * @property {(max: number) => void} setMax
 * @property {(value: number) => void} reset  Pone un valor sin avisar por onChange (lo pide quien lo creó).
 * @property {() => void} focus  Lleva el foco al selector sin desplazar la página.
 */

/**
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * @param {StepperOptions} options
 * @returns {Stepper}
 */
export function createQuantityStepper(options) {
  let { min, max } = options;
  let value = clamp(options.value, min, max);

  const input = el("input", {
    className: "stepper__input mono",
    attrs: {
      type: "number",
      inputmode: "numeric",
      min,
      max,
      step: 1,
      value,
      "aria-label": options.label,
    },
  });

  // Con varios selectores a la vista (uno por tipo), cada botón dice de qué es la unidad.
  const subject = options.of === undefined ? "" : ` de ${options.of}`;

  const decrease = el("button", {
    className: "stepper__btn",
    text: "−",
    attrs: { type: "button", "aria-label": `Quitar una unidad${subject}` },
  });

  const increase = el("button", {
    className: "stepper__btn",
    text: "+",
    attrs: { type: "button", "aria-label": `Añadir una unidad${subject}` },
  });

  /** Refleja el valor en los controles. */
  function render() {
    input.value = String(value);
    input.max = String(max);
    decrease.disabled = value <= min;
    increase.disabled = value >= max;
  }

  /** @param {number} next */
  function commit(next) {
    const safe = clamp(Number.isFinite(next) ? Math.round(next) : value, min, max);
    const changed = safe !== value;
    value = safe;
    render();
    if (changed) {
      options.onChange(value);
    }
  }

  decrease.addEventListener("click", () => commit(value - 1));
  increase.addEventListener("click", () => commit(value + 1));
  // "change" (no "input"): se confirma al salir del campo o pulsar Enter, así
  // borrar el número para escribir otro no dispara cambios intermedios.
  input.addEventListener("change", () => commit(Number(input.value)));

  render();

  return {
    element: el("div", { className: "stepper" }, [decrease, input, increase]),
    getValue: () => value,
    setMax(nextMax) {
      max = Math.max(min, nextMax);
      value = clamp(value, min, max);
      render();
    },
    reset(nextValue) {
      value = clamp(nextValue, min, max);
      render();
    },
    focus() {
      // El botón de sumar es el que casi siempre se usa a continuación; si está
      // desactivado (no cabe ni una unidad más), el campo.
      const target = increase.disabled ? input : increase;
      target.focus({ preventScroll: true });
    },
  };
}
