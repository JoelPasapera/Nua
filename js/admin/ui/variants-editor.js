// @ts-check

/**
 * @file Editor de variantes (tipos, aromas, presentaciones, colores, tallas…).
 * Responsabilidad única: activar o desactivar variantes, elegir qué cambia entre
 * ellas, nombrarlas, darles su foto (subida ahí mismo o elegida entre las del
 * producto) y, si hace falta, un color de muestra, un precio propio o la marca
 * de agotada.
 *
 * La foto de cada variante se guarda también entre las fotos del producto (al
 * final), así que la principal no cambia: la tarjeta de la tienda sigue
 * mostrando la foto principal, y al abrirla aparecen todas las variantes.
 */

import { SINGLE_VARIANT_ID } from "../../data/commerce-rules.js";
import { el, replaceChildren } from "../../lib/dom.js";
import { VARIANT_KINDS, findVariantKind, variantExample } from "../../domain/variant-kinds.js";
import { watchPhotoBackdrop } from "../../ui/components/photo-backdrop.js";
import { displayUrl, thumbOf } from "../image-store.js";
import { centsToInput, parseSoles } from "../money-input.js";
import { slugify, uniqueSlug } from "../slug.js";

/** @typedef {import("../../types.js").ProductVariant} ProductVariant */

const SINGLE = Object.freeze({ id: SINGLE_VARIANT_ID, label: "Única" });

/** Valor de la opción «Otro…» del desplegable: deja escribir un nombre propio. */
const OTHER_KIND = "__otro__";

/** Nombre que se usa si «Otro…» se deja vacío. */
const FALLBACK_KIND = "Opción";

/**
 * @typedef {Object} VariantsEditorOptions
 * @property {string} variantName
 * @property {ProductVariant[]} variants
 * @property {string[]} images
 * @property {(variantName: string, variants: ProductVariant[]) => void} onChange
 * @property {(file: File) => Promise<string | null>} uploadPhoto  Sube una foto al producto y devuelve su ruta.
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
 * Cómo se nombra una variante en los textos de ayuda: «tipo 2», «aroma 1».
 * @param {string} variantName
 * @param {number} index
 * @returns {string}
 */
function rowName(variantName, index) {
  return `${variantName.toLowerCase()} ${index + 1}`;
}

/**
 * @param {VariantsEditorOptions} options
 * @returns {VariantsEditor}
 */
export function createVariantsEditor(options) {
  let variantName = options.variantName;
  // «Otro…» queda elegido si el producto ya usaba un nombre que no está en la lista.
  let customKind = findVariantKind(variantName) === undefined;
  let images = [...options.images];
  let enabled = options.variants.length > 1;
  /** @type {ProductVariant[]} */
  let rows = enabled
    ? options.variants.map((variant) => ({ ...variant }))
    : [{ id: "opcion-1", label: "" }, { id: "opcion-2", label: "" }];
  /** Filas cuya foto se está subiendo (no se puede subir otra a la vez en la misma). */
  /** @type {Set<ProductVariant>} */
  const uploading = new Set();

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

  /* ---------------------------- Qué cambia entre variantes ---------------------------- */

  /**
   * Desplegable con Tipo, Aroma, Presentación… y «Otro…», que abre un campo
   * para escribir un nombre propio.
   * @returns {HTMLElement}
   */
  function createKindField() {
    const select = el("select", {
      className: "select",
      attrs: { id: "variant-kind", "aria-describedby": "variant-kind-help" },
    }, [
      ...VARIANT_KINDS.map((kind) => el("option", { text: kind.name, attrs: { value: kind.name, selected: !customKind && findVariantKind(variantName)?.name === kind.name } })),
      el("option", { text: "Otro…", attrs: { value: OTHER_KIND, selected: customKind } }),
    ]);

    const customInput = el("input", {
      className: "input",
      attrs: {
        type: "text",
        id: "variant-kind-custom",
        value: customKind ? variantName : "",
        placeholder: "Por ejemplo: Sabor",
        "aria-label": "Nombre de lo que cambia entre variantes",
        hidden: !customKind,
      },
      on: {
        input: () => {
          variantName = customInput.value.trim() === "" ? FALLBACK_KIND : customInput.value.trim();
          emit();
        },
        // Los textos de las filas («Tipo 1», «Añadir tipo») se rehacen al salir del campo,
        // no a cada letra: rehacerlos a cada letra le quitaría el foco.
        change: () => render(),
      },
    });

    select.addEventListener("change", () => {
      customKind = select.value === OTHER_KIND;
      if (customKind) {
        variantName = FALLBACK_KIND;
        render();
        const input = body.querySelector("#variant-kind-custom");
        if (input instanceof HTMLInputElement) {
          input.focus();
        }
      } else {
        variantName = select.value;
        render();
      }
      emit();
    });

    return el("div", { className: "field variants-editor__kind" }, [
      el("label", { className: "field__label", text: "¿Qué cambia entre variantes?", attrs: { for: "variant-kind" } }),
      el("div", { className: "variants-editor__kind-inputs" }, [select, customInput]),
      el("span", {
        className: "field__hint",
        text: "Es el nombre que verá el cliente en la ficha: «Tipo: Anticaspa».",
        attrs: { id: "variant-kind-help" },
      }),
    ]);
  }

  /* ---------------------------- Foto de cada variante ---------------------------- */

  /**
   * Cuadro de la foto de una variante: enseña la que tiene o invita a subir una.
   * Al pulsarlo se elige un archivo; la foto sube a las del producto y queda
   * puesta en esta variante.
   * @param {ProductVariant} row
   * @param {number} index
   * @returns {HTMLElement}
   */
  function createPhotoButton(row, index) {
    const isUploading = uploading.has(row);
    const name = row.label.trim() === "" ? rowName(variantName, index) : row.label.trim();

    const fileInput = el("input", {
      className: "visually-hidden",
      attrs: { type: "file", accept: "image/*", tabindex: -1, "aria-hidden": "true" },
    });

    /** @type {HTMLElement} */
    let face;
    if (isUploading) {
      face = el("span", { className: "variant-photo__busy", text: "Subiendo…" });
    } else if (row.image !== undefined) {
      const preview = el("img", { className: "variant-photo__img", attrs: { src: displayUrl(thumbOf(row.image)), alt: "", width: 64, height: 64 } });
      // Una foto con fondo propio llena su cuadro, como en la tienda (admin.css).
      watchPhotoBackdrop(preview);
      face = preview;
    } else {
      face = el("span", { className: "variant-photo__empty" }, [
        el("span", { className: "variant-photo__plus", text: "+", attrs: { "aria-hidden": "true" } }),
        el("span", { text: "Subir foto" }),
      ]);
    }

    const button = el("button", {
      className: row.image === undefined ? "variant-photo" : "variant-photo variant-photo--filled",
      attrs: {
        type: "button",
        disabled: isUploading,
        "aria-label": row.image === undefined ? `Subir foto de ${name}` : `Cambiar la foto de ${name}`,
        title: row.image === undefined ? "Subir foto" : "Cambiar foto",
      },
      on: { click: () => fileInput.click() },
    }, [face]);

    fileInput.addEventListener("change", () => {
      const file = fileInput.files?.[0];
      fileInput.value = "";
      if (file === undefined) {
        return;
      }
      void uploadFor(row, file);
    });

    return el("span", { className: "variant-photo__wrap" }, [button, fileInput]);
  }

  /**
   * Sube la foto de una variante y la deja puesta.
   * @param {ProductVariant} row
   * @param {File} file
   * @returns {Promise<void>}
   */
  async function uploadFor(row, file) {
    uploading.add(row);
    render();
    const path = await options.uploadPhoto(file);
    uploading.delete(row);
    // Mientras subía pudo desactivarse el editor o quitarse la fila: entonces no se asigna.
    if (path !== null && rows.includes(row)) {
      row.image = path;
    }
    render();
    emit();
  }

  /**
   * Desplegable para usar como foto de la variante una de las ya subidas.
   * @param {ProductVariant} row
   * @param {number} index
   * @returns {HTMLSelectElement}
   */
  function createPhotoSelect(row, index) {
    const select = el("select", {
      className: "select variant-row__pick",
      attrs: { "aria-label": `Elegir la foto de ${rowName(variantName, index)} entre las del producto` },
      on: {
        change: () => {
          if (select.value === "") {
            delete row.image;
          } else {
            row.image = select.value;
          }
          render();
          emit();
        },
      },
    }, [
      el("option", { text: "Sin foto propia", attrs: { value: "" } }),
      ...images.map((path, imageIndex) =>
        el("option", { text: imageIndex === 0 ? "Foto 1 (la principal)" : `Foto ${imageIndex + 1}`, attrs: { value: path, selected: row.image === path } }),
      ),
    ]);
    return select;
  }

  /* ---------------------------- Filas ---------------------------- */

  /**
   * @param {ProductVariant} row
   * @param {number} index
   * @returns {HTMLElement}
   */
  function createRow(row, index) {
    const hasColor = row.color !== undefined;

    const nameInput = el("input", {
      className: "input",
      attrs: {
        type: "text",
        value: row.label,
        placeholder: `${variantName} ${index + 1} (p. ej. ${variantExample(variantName)})`,
        "aria-label": `Nombre de ${rowName(variantName, index)}`,
      },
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

    // Precio propio: para una presentación que cuesta distinto (180 ml frente a 375 ml).
    // Vacío, vale el precio del producto, con sus ofertas y su precio por mayor.
    const priceInput = el("input", {
      className: "input mono variant-row__price",
      attrs: {
        type: "text",
        inputmode: "decimal",
        value: row.price === undefined ? "" : centsToInput(row.price),
        placeholder: "El del producto",
        "aria-label": `Precio propio de ${rowName(variantName, index)}, en soles (opcional)`,
      },
      on: {
        input: () => {
          const cents = parseSoles(priceInput.value);
          priceInput.toggleAttribute("aria-invalid", priceInput.value.trim() !== "" && (cents === null || cents === 0));
          if (cents === null || cents === 0) {
            delete row.price;
          } else {
            row.price = cents;
          }
          emit();
        },
      },
    });

    // Agotado: este tipo se terminó, pero el producto sigue a la venta con los demás.
    const soldOutToggle = el("input", {
      className: "checkbox",
      attrs: { type: "checkbox", checked: row.soldOut === true },
      on: {
        change: () => {
          if (soldOutToggle.checked) {
            row.soldOut = true;
          } else {
            delete row.soldOut;
          }
          element.dataset.soldOut = String(soldOutToggle.checked);
          emit();
        },
      },
    });

    const element = el("div", { className: "variant-row", dataset: { soldOut: String(row.soldOut === true) } }, [
      createPhotoButton(row, index),
      el("div", { className: "variant-row__main" }, [
        nameInput,
        el("div", { className: "variant-row__extras" }, [
          createPhotoSelect(row, index),
          el("label", { className: "variant-row__color-field", attrs: { title: "Círculo de color en la tienda (opcional)" } }, [
            colorToggle,
            colorInput,
            el("span", { className: "variant-row__color-text", text: "Color" }),
          ]),
        ]),
        el("div", { className: "variant-row__extras" }, [
          el("label", { className: "variant-row__price-field", attrs: { title: "Solo si este cuesta distinto que el producto" } }, [
            el("span", { text: "Precio propio S/" }),
            priceInput,
          ]),
          el("label", { className: "variant-row__sold-out", attrs: { title: "No se podrá pedir, aunque el producto tenga unidades" } }, [
            soldOutToggle,
            el("span", { text: "Agotado" }),
          ]),
        ]),
      ]),
      el("button", {
        className: "icon-button",
        text: "×",
        attrs: { type: "button", "aria-label": `Quitar ${rowName(variantName, index)}`, disabled: rows.length <= 2 },
        on: {
          click: () => {
            rows = rows.filter((_, i) => i !== index);
            render();
            emit();
          },
        },
      }),
    ]);
    return element;
  }

  function render() {
    if (!enabled) {
      replaceChildren(body, []);
      return;
    }

    replaceChildren(body, [
      el("p", {
        className: "variants-editor__help",
        text: "Cada una con su nombre y su foto. En la tienda, la tarjeta muestra la foto principal del producto; "
          + "al abrirla se ven todas las variantes con su foto y el cliente marca cuántas unidades quiere de cada una. "
          + "Si una cuesta distinto, ponle su precio propio; si se te acabó, márcala como agotada.",
      }),
      createKindField(),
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
            const inputs = body.querySelectorAll(".variant-row__main > input[type='text']");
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
        el("span", { text: "Este producto tiene variantes (tipos, aromas, presentaciones…)" }),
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
