// @ts-check

/**
 * @file Revisión antes de guardar.
 * Responsabilidad única: validar el catálogo y, si falta algo, mostrar la
 * lista de problemas y llevar al producto que hay que completar.
 */

import { el } from "../../lib/dom.js";
import { validateCatalog } from "../catalog-serializer.js";

/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../catalog-serializer.js").ValidationIssue} ValidationIssue */

/** Problemas que se listan como máximo; el resto se resume. */
const MAX_LISTED = 12;

/**
 * @param {AdminStore} admin
 * @param {ValidationIssue[]} issues
 * @returns {void}
 */
function showIssues(admin, issues) {
  const listed = issues.slice(0, MAX_LISTED);
  const rest = issues.length - listed.length;

  const dialog = el("dialog", { className: "dialog admin-confirm", attrs: { "aria-labelledby": "issues-title" } }, [
    el("form", { className: "admin-confirm__body", attrs: { method: "dialog" } }, [
      el("h2", { className: "admin-confirm__title", text: "Antes de guardar, completa esto", attrs: { id: "issues-title" } }),
      el("ul", { className: "issues" }, listed.map((issue) =>
        el("li", {}, [
          el("button", {
            className: "issues__link",
            attrs: { type: "submit", value: issue.productId },
          }, [el("strong", { text: issue.productName }), `: ${issue.message}`]),
        ]),
      )),
      rest > 0 ? el("p", { text: `Y ${rest} más.` }) : null,
      el("div", { className: "admin-confirm__actions" }, [
        el("button", { className: "button", text: "Entendido", attrs: { type: "submit", value: "" } }),
      ]),
    ]),
  ]);

  dialog.addEventListener("close", () => {
    const target = dialog.returnValue === "" ? issues[0].productId : dialog.returnValue;
    admin.select(target);
    dialog.remove();
  });
  document.body.appendChild(dialog);
  dialog.showModal();
}

/**
 * Devuelve true si se puede guardar; si no, muestra qué falta.
 * @param {AdminStore} admin
 * @returns {boolean}
 */
export function ensureValid(admin) {
  const state = admin.store.getState();
  const issues = validateCatalog(state.products, state.categories);
  if (issues.length === 0) {
    return true;
  }
  showIssues(admin, issues);
  return false;
}
