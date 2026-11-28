// @ts-check

/**
 * @file Diálogo «Nueva categoría».
 * Responsabilidad única: pedir el nombre de una categoría (y, opcionalmente,
 * la categoría principal dentro de la que va) y crearla.
 */

import { el } from "../../lib/dom.js";

/** @typedef {import("../../types.js").Category} Category */

/**
 * Abre el diálogo y resuelve con la categoría creada, o null si se cancela.
 * @param {readonly Category[]} categories
 * @param {(name: string, parent: string | undefined) => Category} create
 * @returns {Promise<Category | null>}
 */
export function askNewCategory(categories, create) {
  return new Promise((resolve) => {
    const departments = categories.filter((category) => category.parent === undefined);

    const nameInput = el("input", { className: "input", attrs: { type: "text", required: true, maxlength: 40, id: "new-category-name", placeholder: "Por ejemplo, Perfumes" } });
    const parentSelect = el("select", { className: "select", attrs: { id: "new-category-parent" } }, [
      el("option", { text: "Ninguna: es una categoría principal", attrs: { value: "" } }),
      ...departments.map((department) => el("option", { text: `Dentro de ${department.name}`, attrs: { value: department.id } })),
    ]);
    const error = el("p", { className: "field__error", attrs: { id: "new-category-error" } });

    /** @type {Category | null} */
    let created = null;

    const form = el("form", { className: "admin-confirm__body", attrs: { method: "dialog" } }, [
      el("h2", { className: "admin-confirm__title", text: "Nueva categoría", attrs: { id: "new-category-title" } }),
      el("div", { className: "field" }, [el("label", { className: "field__label", text: "Nombre", attrs: { for: "new-category-name" } }), nameInput, error]),
      el("div", { className: "field" }, [el("label", { className: "field__label", text: "Va dentro de", attrs: { for: "new-category-parent" } }), parentSelect]),
      el("div", { className: "admin-confirm__actions" }, [
        el("button", { className: "button button--ghost", text: "Cancelar", attrs: { type: "submit", value: "cancel", formnovalidate: true } }),
        el("button", { className: "button", text: "Crear categoría", attrs: { type: "submit", value: "ok" } }),
      ]),
    ]);

    const dialog = el("dialog", { className: "dialog admin-confirm", attrs: { "aria-labelledby": "new-category-title" } }, [form]);

    form.addEventListener("submit", (event) => {
      const submitter = /** @type {SubmitEvent} */ (event).submitter;
      if (submitter instanceof HTMLButtonElement && submitter.value === "cancel") {
        return;
      }
      const name = nameInput.value.trim();
      const duplicate = categories.some((category) => category.name.toLowerCase() === name.toLowerCase());
      if (name === "" || duplicate) {
        event.preventDefault();
        error.textContent = name === "" ? "Escribe un nombre." : "Ya existe una categoría con ese nombre.";
        nameInput.setAttribute("aria-invalid", "true");
        nameInput.focus();
        return;
      }
      created = create(name, parentSelect.value === "" ? undefined : parentSelect.value);
    });

    dialog.addEventListener("close", () => {
      resolve(created);
      dialog.remove();
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    nameInput.focus();
  });
}
