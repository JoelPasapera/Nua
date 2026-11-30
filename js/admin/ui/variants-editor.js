// @ts-check

/**
 * @file Editor de variantes (aromas, colores, tallas…).
 * Responsabilidad única: activar o desactivar variantes, nombrarlas, darles un
 * color de muestra opcional y asociarles una de las fotos del producto.
 */

import { el, replaceChildren } from "../../lib/dom.js";
import { watchPhotoBackdrop } from "../../ui/components/photo-backdrop.js";
import { displayUrl, thumbOf } from "../image-store.js";
import { slugify, uniqueSlug } from "../slug.js";

/** @typedef {import("../../types.js").ProductVariant} ProductVariant */

const SINGLE = Object.freeze({ id: "unica", label: "Única" });
const KIND_SUGGESTIONS = ["Aroma", "Color", "Talla", "Tamaño", "Presentación"];

/**
 * @typedef {Object} VariantsEditorOptions
 * @property {string} variantName
 * @property {ProductVariant[]} variants
 * @property {string[]} images
 * @property {(variantName: string, variants: ProductVariant[]) => void} onChange
 */

/**
 * @typedef {Object} VariantsEditor
 * @property {HTMLElement} element
 * @property {(images: string[]) => void} setImages  Refresca las fotos disponibles.
 */

/**
 * Recalcula los ids a partir de los nombres, sin repetir. Modifica las filas en
 * su sitio: los campos del formulario guardan referencia a esos mismos objetos.
 * @param {ProductVariant[]} variants
 * @returns {void}
 */
function assignIds(variants) {
  /** @type {Set<string>} */
  const taken = new Set();
  variants.forEach((variant, index) => {
    variant.id = uniqueSlug(variant.label.trim() === "" ? `opcion-${index + 1}` : slugify(variant.label), taken);
    taken.add(variant.id);
  });
}

/**
 * @param {VariantsEditorOptions} options
 * @returns {VariantsEditor}
 */
export function createVariantsEditor(options) {
  let variantName = options.variantName;
  let images = [...options.images];
  let enabled = options.variants.length > 1;
  /** @type {ProductVariant[]} */
  let rows = enabled
    ? options.variants.map((variant) => ({ ...variant }))
    : [{ id: "opcion-1", label: "" }, { id: "opcion-2", label: "" }];

  const body = el("div", { className: "variants-editor__body" });
  const toggle = el("input", { className: "checkbox", attrs: { type: "checkbox", checked: enabled, id: "variants-toggle" } });

  function emit() {
    if (!enabled) {
      options.onChange(variantName, [{ ...SINGLE }]);
      return;
    }
    assignIds(rows);
    options.onChange(variantName, rows.map((row) => ({ ...row })));
  }

  /**
   * @param {ProductVariant} row
   * @param {number} index
   * @returns {HTMLElement}
   */
  function createRow(row, index) {
    const hasColor = row.color !== undefined;

    const nameInput = el("input", {
      className: "input",
      attrs: { type: "text", value: row.label, placeholder: `${variantName} ${index + 1} (p. ej. Lavanda)`, "aria-label": `Nombre de ${variantName.toLowerCase()} ${index + 1}` },
      on: {
        input: () => {
          row.label = nameInput.value;
          emit();
        },
      },
    });

    const colorInput = el("input", {
      className: "variant-row__color",
      attrs: { type: "color", value: row.color ?? "#7cbf3a", disabled: !hasColor, "aria-label": "Color de muestra" },
      on: {
        input: () => {
          row.color = colorInput.value;
          emit();
        },
      },
    });

    const colorToggle = el("input", {
      className: "checkbox",
      attrs: { type: "checkbox", checked: hasColor, "aria-label": "Mostrar como círculo de color" },
      on: {
        change: () => {
          colorInput.disabled = !colorToggle.checked;
          if (colorToggle.checked) {
            row.color = colorInput.value;
          } else {
            delete row.color;
          }
          emit();
        },
      },
    });

    const preview = el("img", { className: "variant-row__preview", attrs: { alt: "", width: 48, height: 48 } });
    // Una foto con fondo propio llena su cuadro, como en la tienda (admin.css).
    watchPhotoBackdrop(preview);
    const updatePreview = () => {
      preview.hidden = row.image === undefined;
      if (row.image !== undefined) {
        preview.src = displayUrl(thumbOf(row.image));
      }
    };

    const photoSelect = el("select", {
      className: "select",
      attrs: { "aria-label": `Foto de ${variantName.toLowerCase()} ${index + 1}` },
      on: {
        change: () => {
          if (photoSelect.value === "") {
            delete row.image;
          } else {
            row.image = photoSelect.value;
          }
          updatePreview();
          emit();
        },
      },
    }, [
      el("option", { text: "Sin foto propia", attrs: { value: "" } }),
      ...images.map((path, imageIndex) =>
        el("option", { text: imageIndex === 0 ? "Foto 1 (principal)" : `Foto ${imageIndex + 1}`, attrs: { value: path, selected: row.image === path } }),
      ),
    ]);
    updatePreview();

    return el("div", { className: "variant-row" }, [
      nameInput,
      el("label", { className: "variant-row__color-field" }, [colorToggle, colorInput, el("span", { className: "visually-hidden", text: "Color" })]),
      el("div", { className: "variant-row__photo" }, [photoSelect, preview]),
      el("button", {
        className: "icon-button",
        text: "×",
        attrs: { type: "button", "aria-label": `Quitar ${variantName.toLowerCase()} ${index + 1}`, disabled: rows.length <= 2 },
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
    if (!enabled) {
      replaceChildren(body, []);
      return;
    }

    const kindInput = el("input", {
      className: "input",
      attrs: { type: "text", value: variantName, list: "variant-kinds", "aria-label": "Qué cambia entre variantes" },
      on: {
        input: () => {
          variantName = kindInput.value.trim() === "" ? "Opción" : kindInput.value.trim();
          emit();
        },
      },
    });

    replaceChildren(body, [
      el("label", { className: "field variants-editor__kind" }, [
        el("span", { className: "field__label", text: "¿Qué cambia entre variantes?" }),
        kindInput,
        el("datalist", { attrs: { id: "variant-kinds" } }, KIND_SUGGESTIONS.map((kind) => el("option", { attrs: { value: kind } }))),
      ]),
      el("div", { className: "variant-row variant-row--head", attrs: { "aria-hidden": "true" } }, [
        el("span", { text: "Nombre" }),
        el("span", { text: "Color" }),
        el("span", { text: "Foto" }),
        el("span"),
      ]),
      ...rows.map(createRow),
      el("button", {
        className: "button button--ghost button--small",
        text: `Añadir ${variantName.toLowerCase()}`,
        attrs: { type: "button" },
        on: {
          click: () => {
            rows = [...rows, { id: `opcion-${rows.length + 1}`, label: "" }];
            render();
            emit();
            const inputs = body.querySelectorAll(".variant-row:not(.variant-row--head) input[type='text']");
            const last = inputs[inputs.length - 1];
            if (last instanceof HTMLInputElement) {
              last.focus();
            }
          },
        },
      }),
    ]);
  }

  toggle.addEventListener("change", () => {
    enabled = toggle.checked;
    render();
    emit();
  });

  render();

  return {
    element: el("div", { className: "variants-editor" }, [
      el("label", { className: "filter-option" }, [
        toggle,
        el("span", { text: "Este producto tiene variantes (aromas, colores, tallas…)" }),
      ]),
      body,
    ]),
    setImages(nextImages) {
      images = [...nextImages];
      // Una variante cuya foto se quitó vuelve a "sin foto propia".
      for (const row of rows) {
        if (row.image !== undefined && !images.includes(row.image)) {
          delete row.image;
        }
      }
      render();
      emit();
    },
  };
}
