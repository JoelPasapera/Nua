// @ts-check

/**
 * @file Editor de características (ficha técnica).
 * Responsabilidad única: editar la lista de pares «Característica: valor» que
 * aparece en la ficha del producto (Contenido: 400 ml, Libre de: parabenos…).
 */

import { el, replaceChildren } from "../../lib/dom.js";

/**
 * @param {Array<[string, string]>} initial
 * @param {(specs: Array<[string, string]>) => void} onChange
 * @returns {HTMLElement}
 */
export function createSpecsEditor(initial, onChange) {
  /** @type {Array<[string, string]>} */
  let rows = initial.length > 0 ? initial.map(([term, value]) => [term, value]) : [["", ""]];
  const list = el("div", { className: "specs-editor__rows" });

  const emit = () => onChange(rows.map(([term, value]) => [term, value]));

  /**
   * @param {[string, string]} row
   * @param {number} index
   * @returns {HTMLElement}
   */
  function createRow(row, index) {
    const term = el("input", {
      className: "input",
      attrs: { type: "text", value: row[0], placeholder: "Característica (p. ej. Contenido)", "aria-label": `Característica ${index + 1}` },
      on: { input: () => { row[0] = term.value; emit(); } },
    });
    const value = el("input", {
      className: "input",
      attrs: { type: "text", value: row[1], placeholder: "Valor (p. ej. 400 ml)", "aria-label": `Valor ${index + 1}` },
      on: { input: () => { row[1] = value.value; emit(); } },
    });
    return el("div", { className: "spec-row" }, [
      term,
      value,
      el("button", {
        className: "icon-button",
        text: "×",
        attrs: { type: "button", "aria-label": `Quitar característica ${index + 1}` },
        on: {
          click: () => {
            rows = rows.filter((_, i) => i !== index);
            if (rows.length === 0) {
              rows = [["", ""]];
            }
            render();
            emit();
          },
        },
      }),
    ]);
  }

  function render() {
    replaceChildren(list, rows.map(createRow));
  }

  render();

  return el("div", { className: "specs-editor" }, [
    list,
    el("button", {
      className: "button button--ghost button--small",
      text: "Añadir característica",
      attrs: { type: "button" },
      on: {
        click: () => {
          rows = [...rows, ["", ""]];
          render();
          const inputs = list.querySelectorAll("input");
          inputs[inputs.length - 2]?.focus();
        },
      },
    }),
  ]);
}
