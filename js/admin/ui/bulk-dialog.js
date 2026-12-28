// @ts-check

/**
 * @file Diálogo «Cambios en bloque».
 * Responsabilidad única: elegir productos (por categoría) y una acción de
 * precio, mostrar la lista de cambios antes de aplicarla y aplicarla con
 * opción de deshacer.
 */

import { el, requireElement } from "../../lib/dom.js";
import { formatMoney, pluralize } from "../../lib/format.js";
import { addDays, formatSaleEnd, isValidDate, todayInLima } from "../../domain/sale-window.js";
import { applyChanges, planBulk } from "../bulk/price-ops.js";

/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../../ui/toast.js").Toaster} Toaster */
/** @typedef {import("../../types.js").Category} Category */
/** @typedef {import("../bulk/price-ops.js").BulkAction} BulkAction */
/** @typedef {import("../bulk/price-ops.js").PriceChange} PriceChange */
/** @typedef {import("../bulk/price-ops.js").PriceState} PriceState */
/** @typedef {import("../bulk/price-ops.js").Rounding} Rounding */

/** Filas de la vista previa que se muestran; el resto se resume. */
const PREVIEW_LIMIT = 40;

/**
 * El próximo domingo en Lima (si hoy es domingo, el de la semana que viene):
 * el fin de oferta más pedido.
 * @returns {string}
 */
function nextSunday() {
  const today = todayInLima();
  const [year, month, day] = today.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const daysAhead = weekday === 0 ? 7 : 7 - weekday;
  return addDays(today, daysAhead);
}

/**
 * Opciones de categoría: todas, cada departamento entero y sus subcategorías.
 * @param {readonly Category[]} categories
 * @returns {HTMLOptionElement[]}
 */
function scopeOptions(categories) {
  /** @type {HTMLOptionElement[]} */
  const options = [el("option", { text: "Todos los productos", attrs: { value: "" } })];
  for (const department of categories.filter((category) => category.parent === undefined)) {
    options.push(el("option", { text: department.name, attrs: { value: department.id } }));
    for (const child of categories.filter((category) => category.parent === department.id)) {
      options.push(el("option", { text: `   ${child.name}`, attrs: { value: child.id } }));
    }
  }
  return options;
}

/**
 * "S/ 12.90" o "S/ 10.90 (antes S/ 12.90, hasta el domingo 6 de diciembre)".
 * @param {PriceState} state
 * @returns {string}
 */
function describePrice(state) {
  if (state.compareAt === undefined) {
    return formatMoney(state.price);
  }
  const ends = state.saleEndsAt === undefined ? "" : `, hasta el ${formatSaleEnd(state.saleEndsAt)}`;
  return `${formatMoney(state.price)} (antes ${formatMoney(state.compareAt)}${ends})`;
}

/**
 * @param {string} name
 * @param {string} value
 * @param {string} label
 * @param {boolean} checked
 * @returns {HTMLLabelElement}
 */
function radio(name, value, label, checked) {
  return el("label", { className: "export-department" }, [el("input", { attrs: { type: "radio", name, value, checked } }), label]);
}

/**
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @returns {void}
 */
function openBulkDialog(admin, toast) {
  const state = admin.store.getState();

  const scope = el("select", { className: "input", attrs: { id: "bulk-scope" } }, scopeOptions(state.categories));
  const onlyInStock = el("input", { attrs: { type: "checkbox", id: "bulk-instock" } });

  const percentInput = el("input", { className: "input mono", attrs: { id: "bulk-value", type: "text", inputmode: "decimal", value: "10" } });
  const unitSelect = el("select", { className: "input", attrs: { "aria-label": "Unidad" } }, [
    el("option", { text: "%", attrs: { value: "percent" } }),
    el("option", { text: "S/", attrs: { value: "amount" } }),
  ]);
  const directionSelect = el("select", { className: "input", attrs: { "aria-label": "Subir o bajar" } }, [
    el("option", { text: "Subir", attrs: { value: "up" } }),
    el("option", { text: "Bajar", attrs: { value: "down" } }),
  ]);
  const saleInput = el("input", { className: "input mono", attrs: { id: "bulk-sale", type: "text", inputmode: "decimal", value: "15" } });
  const endsInput = el("input", { className: "input mono", attrs: { id: "bulk-ends", type: "date", min: todayInLima(), value: nextSunday() } });
  const roundingSelect = el("select", { className: "input", attrs: { id: "bulk-rounding" } }, [
    el("option", { text: "Terminar en .90 (S/ 14.90)", attrs: { value: "ninety" } }),
    el("option", { text: "A 10 céntimos (S/ 14.30)", attrs: { value: "ten" } }),
    el("option", { text: "Sin redondear", attrs: { value: "none" } }),
  ]);

  const adjustFields = el("div", { className: "bulk-row" }, [directionSelect, percentInput, unitSelect]);
  const saleFields = el("div", { className: "bulk-sale" }, [
    el("label", { className: "field" }, [el("span", { className: "field__label", text: "Descuento (%)" }), saleInput]),
    el("label", { className: "field" }, [el("span", { className: "field__label", text: "Hasta el (incluido)" }), endsInput, el("span", { className: "field__optional", text: "Vacío: sin fecha de fin." })]),
  ]);
  const roundingField = el("label", { className: "field" }, [el("span", { className: "field__label", text: "Redondeo" }), roundingSelect]);

  const summary = el("p", { className: "bulk-summary", attrs: { role: "status", "aria-live": "polite" } });
  const preview = el("ul", { className: "bulk-preview" });
  // Subir o bajar arrastra los precios propios de las variantes y el precio por mayor: se avisa
  // aquí, antes de aplicar, para que nadie lo descubra después en la tienda.
  const extrasNote = el("p", { className: "bulk-extras", attrs: { hidden: true } });
  const apply = el("button", { className: "button", text: "Aplicar cambios", attrs: { type: "submit", disabled: true } });

  const form = el("form", { className: "admin-confirm__body", attrs: { method: "dialog" } }, [
    el("h2", { className: "admin-confirm__title", text: "Cambios en bloque", attrs: { id: "bulk-title" } }),

    el("div", { className: "bulk-row bulk-row--scope" }, [
      el("label", { className: "field" }, [el("span", { className: "field__label", text: "Productos" }), scope]),
      el("label", { className: "settings-toggle bulk-instock" }, [onlyInStock, el("span", { text: "Solo los que tienen stock" })]),
    ]),

    el("fieldset", { className: "export-group" }, [
      el("legend", { className: "settings__group", text: "Qué hacer" }),
      radio("action", "adjust", "Subir o bajar el precio", true),
      radio("action", "sale", "Poner en oferta", false),
      radio("action", "endSale", "Quitar las ofertas (vuelve el precio anterior)", false),
    ]),
    adjustFields,
    saleFields,
    roundingField,

    summary,
    preview,
    extrasNote,
    el("div", { className: "admin-confirm__actions" }, [
      el("button", { className: "button button--ghost", text: "Cerrar", attrs: { type: "button", value: "cancel" } }),
      apply,
    ]),
  ]);

  const dialog = el("dialog", { className: "dialog admin-confirm admin-confirm--wide", attrs: { "aria-labelledby": "bulk-title" } }, [form]);

  /** Cambios calculados con las opciones actuales. */
  /** @type {PriceChange[]} */
  let changes = [];

  /**
   * Lee un número escrito con punto o coma.
   * @param {HTMLInputElement} input
   * @returns {number | null}
   */
  function readNumber(input) {
    const value = Number(input.value.trim().replace(",", "."));
    return input.value.trim() !== "" && Number.isFinite(value) && value >= 0 ? value : null;
  }

  /** @returns {BulkAction | string} La acción, o el motivo por el que aún no se puede calcular. */
  function readAction() {
    const kind = new FormData(form).get("action");
    const rounding = /** @type {Rounding} */ (roundingSelect.value);
    if (kind === "endSale") {
      return { kind: "endSale" };
    }
    if (kind === "sale") {
      const percent = readNumber(saleInput);
      if (percent === null || percent <= 0 || percent >= 90) {
        return "Escribe un descuento entre 1 y 89 %.";
      }
      const endsAt = endsInput.value === "" ? null : endsInput.value;
      if (endsAt !== null && (!isValidDate(endsAt) || endsAt < todayInLima())) {
        return "La fecha de fin no puede ser anterior a hoy.";
      }
      return { kind: "sale", percent, endsAt, rounding };
    }
    const amount = readNumber(percentInput);
    if (amount === null || amount === 0) {
      return "Escribe cuánto subir o bajar.";
    }
    const sign = directionSelect.value === "down" ? -1 : 1;
    if (unitSelect.value === "percent") {
      if (sign < 0 && amount >= 90) {
        return "Bajar más de 89 % parece un error.";
      }
      return { kind: "adjust", mode: "percent", value: sign * amount, rounding };
    }
    return { kind: "adjust", mode: "amount", value: sign * Math.round(amount * 100), rounding };
  }

  /** Recalcula y pinta la vista previa. */
  function refresh() {
    const kind = new FormData(form).get("action");
    adjustFields.hidden = kind !== "adjust";
    saleFields.hidden = kind !== "sale";
    roundingField.hidden = kind === "endSale";

    const action = readAction();
    if (typeof action === "string") {
      changes = [];
      summary.textContent = action;
      preview.replaceChildren();
      extrasNote.hidden = true;
      apply.disabled = true;
      return;
    }
    const current = admin.store.getState();
    changes = planBulk(current.products, current.categories, { categoryId: scope.value, onlyInStock: onlyInStock.checked }, action);
    summary.textContent = changes.length === 0
      ? "Ningún producto cambia con estas opciones."
      : `${pluralize(changes.length, "producto cambia", "productos cambian")}:`;
    preview.replaceChildren(
      ...changes.slice(0, PREVIEW_LIMIT).map((change) =>
        el("li", { className: "bulk-preview__item" }, [
          el("span", { className: "bulk-preview__name", text: change.name }),
          el("span", { className: "bulk-preview__prices mono" }, [
            el("s", { text: describePrice(change.before) }),
            " → ",
            el("strong", { text: describePrice(change.after) }),
          ]),
        ]),
      ),
      changes.length > PREVIEW_LIMIT ? el("li", { className: "bulk-preview__more", text: `Y ${changes.length - PREVIEW_LIMIT} más.` }) : "",
    );
    const withExtras = changes.filter((change) => change.variantPrices !== undefined || change.wholesale !== undefined).length;
    extrasNote.hidden = withExtras === 0;
    if (withExtras > 0) {
      extrasNote.textContent = `En ${pluralize(withExtras, "producto", "productos")} también cambian, en la misma proporción, los precios propios de sus variantes o su precio por mayor.`;
    }
    apply.disabled = changes.length === 0;
  }

  form.addEventListener("input", refresh);
  form.addEventListener("change", refresh);
  form.querySelector('button[value="cancel"]')?.addEventListener("click", () => dialog.close());
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (changes.length === 0) {
      return;
    }
    const count = changes.length;
    const previous = admin.replaceProducts(applyChanges(admin.store.getState().products, changes));
    dialog.close();
    toast.show(`Cambiaste el precio de ${pluralize(count, "producto", "productos")}. Publica para que se vea en la tienda.`, {
      tone: "success",
      durationMs: 10000,
      action: { label: "Deshacer", onClick: () => admin.replaceProducts(previous) },
    });
  });
  dialog.addEventListener("close", () => dialog.remove());

  document.body.appendChild(dialog);
  dialog.showModal();
  refresh();
}

/**
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @returns {void}
 */
export function initBulkPrices(admin, toast) {
  const button = requireElement("[data-bulk-prices]", HTMLButtonElement);
  button.addEventListener("click", () => openBulkDialog(admin, toast));
}
