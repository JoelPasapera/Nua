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
 * @property {(value: number) => void} onChange
 */

/**
 * @typedef {Object} Stepper
 * @property {HTMLElement} element
 * @property {() => number} getValue
 * @property {(max: number) => void} setMax
 * @property {(value: number) => void} reset  Pone un valor sin avisar por onChange (lo pide quien lo creó).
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

  const decrease = el("button", {
    className: "stepper__btn",
    text: "−",
    attrs: { type: "button", "aria-label": "Quitar una unidad" },
  });

  const increase = el("button", {
    className: "stepper__btn",
    text: "+",
    attrs: { type: "button", "aria-label": "Añadir una unidad" },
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
  };
}
