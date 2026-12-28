// @ts-check

/**
 * @file Editor del precio por mayor de un producto.
 * Responsabilidad única: editar la lista de escalones «desde N unidades, S/ X
 * cada una», avisar al momento de lo que esté mal y entregar la lista a quien
 * lo usa (el formulario del producto).
 *
 * La regla de qué es un precio por mayor válido no vive aquí sino en el
 * dominio (js/domain/line-price.js, `wholesaleIssue`): es la misma con la que
 * el panel decide si se puede publicar.
 */

import { MAX_PRICE_TIERS, wholesaleIssue } from "../../domain/line-price.js";
import { el, replaceChildren } from "../../lib/dom.js";
import { formatMoney } from "../../lib/format.js";
import { centsToInput, parseSoles } from "../money-input.js";

/** @typedef {import("../../types.js").PriceTier} PriceTier */

/**
 * Lo que hay escrito en una fila. Los campos guardan el texto tal como se
 * escribió: una fila a medio llenar no es todavía un escalón.
 * @typedef {Object} TierRow
 * @property {string} qty    Unidades mínimas, como texto del campo.
 * @property {string} price  Precio por unidad en soles, como texto del campo.
 */

/**
 * @typedef {Object} WholesaleEditorOptions
 * @property {readonly PriceTier[]} tiers       Los escalones que el producto ya tiene.
 * @property {() => number} getRegularPrice     Precio normal del producto ahora, en céntimos (0 si aún no tiene).
 * @property {(tiers: PriceTier[]) => void} onChange  La lista cambió (solo los escalones completos).
 */

/**
 * @typedef {Object} WholesaleEditor
 * @property {HTMLElement} element
 * @property {() => void} refresh  Vuelve a comprobar los escalones (cuando cambia el precio del producto).
 */

/**
 * Lee las unidades mínimas de un campo.
 * @param {string} text
 * @returns {number | null} null si está vacío o no es un entero positivo.
 */
function parseUnits(text) {
  const clean = text.trim();
  if (!/^\d+$/.test(clean)) {
    return null;
  }
  return Number(clean);
}

/**
 * Los escalones completos de unas filas: los que tienen las dos cifras.
 * @param {readonly TierRow[]} rows
 * @returns {PriceTier[]}
 */
function tiersFrom(rows) {
  /** @type {PriceTier[]} */
  const tiers = [];
  for (const row of rows) {
    const minQty = parseUnits(row.qty);
    const price = parseSoles(row.price);
    if (minQty !== null && price !== null) {
      tiers.push({ minQty, price });
    }
  }
  return tiers;
}

/**
 * ¿Le falta algo a la fila? (vacía del todo no cuenta: se ignora sin más)
 * @param {TierRow} row
 * @returns {boolean}
 */
function isHalfFilled(row) {
  const isEmpty = row.qty.trim() === "" && row.price.trim() === "";
  if (isEmpty) {
    return false;
  }
  return parseUnits(row.qty) === null || parseSoles(row.price) === null;
}

/**
 * @param {WholesaleEditorOptions} options
 * @returns {WholesaleEditor}
 */
export function createWholesaleEditor(options) {
  /** @type {TierRow[]} */
  let rows = options.tiers.map((tier) => ({ qty: String(tier.minQty), price: centsToInput(tier.price) }));

  const list = el("ul", { className: "wholesale-editor__rows" });
  const note = el("p", { className: "wholesale-editor__note", attrs: { "aria-live": "polite" } });
  const addButton = el("button", {
    className: "link-button",
    text: "Añadir precio por mayor",
    attrs: { type: "button" },
    on: {
      click: () => {
        rows = [...rows, { qty: "", price: "" }];
        render();
        const inputs = list.querySelectorAll(".wholesale-row__qty");
        const last = inputs[inputs.length - 1];
        if (last instanceof HTMLInputElement) {
          last.focus();
        }
      },
    },
  });

  /** Entrega a quien usa el editor los escalones completos. */
  function emit() {
    options.onChange(tiersFrom(rows));
  }

  /**
   * Dice debajo de las filas lo que pasará en la tienda, o lo que está mal.
   * Lo que está mal es lo mismo que impedirá publicar.
   */
  function renderNote() {
    const tiers = tiersFrom(rows);
    const halfFilled = rows.some(isHalfFilled);
    const regularPrice = options.getRegularPrice();

    /** @type {string} */
    let problem = "";
    if (halfFilled) {
      problem = "Completa las unidades y el precio de cada fila (o quita la que sobre).";
    } else if (tiers.length > 0 && regularPrice > 0) {
      problem = wholesaleIssue(tiers, regularPrice) ?? "";
    }

    note.dataset.state = problem === "" ? "ok" : "problem";
    if (problem !== "") {
      note.textContent = problem;
      return;
    }
    if (tiers.length === 0) {
      note.textContent = "";
      return;
    }
    const steps = tiers.map((tier) => `${tier.minQty} o más, ${formatMoney(tier.price)} c/u`);
    note.textContent = `En la tienda: llevando ${steps.join("; ")}.`;
  }

  /**
   * @param {TierRow} row
   * @param {number} index
   * @returns {HTMLElement}
   */
  function createRow(row, index) {
    const position = index + 1;
    const qtyInput = el("input", {
      className: "input mono wholesale-row__qty",
      attrs: {
        type: "text",
        inputmode: "numeric",
        value: row.qty,
        placeholder: "6",
        "aria-label": `Precio por mayor ${position}: desde cuántas unidades`,
      },
      on: {
        input: () => {
          row.qty = qtyInput.value;
          qtyInput.toggleAttribute("aria-invalid", row.qty.trim() !== "" && parseUnits(row.qty) === null);
          renderNote();
          emit();
        },
      },
    });
    const priceInput = el("input", {
      className: "input mono wholesale-row__price",
      attrs: {
        type: "text",
        inputmode: "decimal",
        value: row.price,
        placeholder: "0.00",
        "aria-label": `Precio por mayor ${position}: precio de cada unidad, en soles`,
      },
      on: {
        input: () => {
          row.price = priceInput.value;
          priceInput.toggleAttribute("aria-invalid", row.price.trim() !== "" && parseSoles(row.price) === null);
          renderNote();
          emit();
        },
      },
    });

    return el("li", { className: "wholesale-row" }, [
      el("span", { className: "wholesale-row__word", text: "Desde" }),
      qtyInput,
      el("span", { className: "wholesale-row__word", text: "unidades, S/" }),
      priceInput,
      el("span", { className: "wholesale-row__word", text: "cada una" }),
      el("button", {
        className: "icon-button",
        text: "×",
        attrs: { type: "button", "aria-label": `Quitar el precio por mayor ${position}` },
        on: {
          click: () => {
            rows = rows.filter((_, i) => i !== index);
            render();
            emit();
          },
        },
      }),
    ]);
  }

  function render() {
    replaceChildren(list, rows.map(createRow));
    list.hidden = rows.length === 0;
    // Más escalones no caben en la ficha del producto ni hacen falta.
    addButton.hidden = rows.length >= MAX_PRICE_TIERS;
    addButton.textContent = rows.length === 0 ? "Añadir precio por mayor" : "Añadir otro escalón";
    renderNote();
  }

  render();

  return {
    element: el("div", { className: "wholesale-editor field field--wide" }, [
      el("span", { className: "field__label" }, ["Precio por mayor ", el("span", { className: "field__optional", text: "(opcional)" })]),
      el("p", {
        className: "field__hint",
        text: "Si se llevan varias unidades, cada una cuesta menos. Cuentan las unidades de todo el producto, "
          + "sumando sus variantes (salvo las que tienen precio propio).",
      }),
      list,
      addButton,
      note,
    ]),
    refresh: renderNote,
  };
}
