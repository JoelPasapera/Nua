// @ts-check

/**
 * @file Diálogo de confirmación.
 * Responsabilidad única: preguntar antes de una acción que borra algo y
 * devolver la respuesta como promesa. Usa <dialog> nativo (foco atrapado,
 * Escape para cancelar).
 */

import { el } from "../../lib/dom.js";

/**
 * @typedef {Object} ConfirmOptions
 * @property {string} title
 * @property {string} message
 * @property {string} confirmLabel  Verbo de la acción ("Eliminar producto").
 * @property {boolean} [danger]
 */

/**
 * @param {ConfirmOptions} options
 * @returns {Promise<boolean>}
 */
export function confirmAction(options) {
  return new Promise((resolve) => {
    const dialog = el("dialog", { className: "dialog admin-confirm", attrs: { "aria-labelledby": "confirm-title" } }, [
      el("form", { className: "admin-confirm__body", attrs: { method: "dialog" } }, [
        el("h2", { className: "admin-confirm__title", text: options.title, attrs: { id: "confirm-title" } }),
        el("p", { text: options.message }),
        el("div", { className: "admin-confirm__actions" }, [
          el("button", { className: "button button--ghost", text: "Cancelar", attrs: { value: "cancel", type: "submit" } }),
          el("button", {
            className: options.danger === true ? "button button--danger" : "button",
            text: options.confirmLabel,
            attrs: { value: "ok", type: "submit" },
          }),
        ]),
      ]),
    ]);

    dialog.addEventListener("close", () => {
      resolve(dialog.returnValue === "ok");
      dialog.remove();
    });

    document.body.appendChild(dialog);
    dialog.showModal();
  });
}
