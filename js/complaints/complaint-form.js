// @ts-check

/**
 * @file Formulario del Libro de Reclamaciones.
 * Responsabilidad única: reunir los datos, validarlos con las mismas reglas
 * que el servidor (domain/complaint.js), marcar cada error junto a su campo,
 * enviar la hoja y mostrar la constancia con opción de imprimirla.
 */

import { el, requireElement } from "../lib/dom.js";
import { KIND_DEFINITIONS, LEGAL_NOTES, formatDate, validateComplaint } from "../domain/complaint.js";
import { submitComplaint } from "../data/complaints-api.js";
import { createComplaintSheet } from "./complaint-sheet.js";

/**
 * Datos del formulario como objeto plano (los checkbox como booleanos).
 * @param {HTMLFormElement} form
 * @returns {Record<string, unknown>}
 */
function collect(form) {
  const data = new FormData(form);
  /** @type {Record<string, unknown>} */
  const payload = {};
  for (const [name, value] of data.entries()) {
    payload[name] = typeof value === "string" ? value : "";
  }
  payload.isMinor = data.get("isMinor") !== null;
  payload.accepted = data.get("accepted") !== null;
  return payload;
}

/**
 * Muestra los errores junto a cada campo (y limpia los demás).
 * @param {HTMLFormElement} form
 * @param {Record<string, string>} errors
 * @returns {HTMLElement | null}  El primer campo con error, para llevarle el foco.
 */
function showErrors(form, errors) {
  /** @type {HTMLElement | null} */
  let first = null;
  for (const message of form.querySelectorAll(".field__error")) {
    const field = message.id.replace(/^c-/, "").replace(/-error$/, "");
    message.textContent = errors[field] ?? "";
    const control = form.querySelector(`[name="${field}"]`);
    if (control instanceof HTMLElement) {
      if (errors[field] === undefined) {
        control.removeAttribute("aria-invalid");
      } else {
        control.setAttribute("aria-invalid", "true");
        control.setAttribute("aria-describedby", message.id);
        first ??= control;
      }
    }
  }
  return first;
}

/**
 * @returns {void}
 */
export function initComplaintForm() {
  const form = requireElement("[data-complaint-form]", HTMLFormElement);
  const status = requireElement("[data-form-status]", HTMLElement);
  const receipt = requireElement("[data-receipt]", HTMLElement);
  const submit = requireElement('button[type="submit"]', HTMLButtonElement, form);
  const guardian = requireElement("[data-guardian]", HTMLElement);
  const minorToggle = requireElement("[data-minor-toggle]", HTMLInputElement);

  // Definiciones y leyendas que exige el reglamento, desde una sola fuente.
  for (const node of form.querySelectorAll("[data-kind-definition]")) {
    const kind = /** @type {"reclamo" | "queja"} */ (/** @type {HTMLElement} */ (node).dataset.kindDefinition);
    node.textContent = KIND_DEFINITIONS[kind];
  }
  requireElement("[data-legal-notes]", HTMLElement).replaceChildren(...LEGAL_NOTES.map((note) => el("li", { text: note })));

  minorToggle.addEventListener("change", () => {
    guardian.hidden = !minorToggle.checked;
  });

  requireElement("[data-print]", HTMLButtonElement).addEventListener("click", () => window.print());
  submit.disabled = false;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.textContent = "";
    const payload = collect(form);
    const check = validateComplaint(payload);
    if (!check.ok) {
      showErrors(form, check.errors)?.focus();
      status.textContent = "Revisa los campos marcados.";
      return;
    }
    showErrors(form, {});

    submit.disabled = true;
    submit.textContent = "Enviando…";
    const result = await submitComplaint(payload);
    submit.disabled = false;
    submit.textContent = "Enviar hoja de reclamación";

    if (!result.ok) {
      showErrors(form, result.fields)?.focus();
      status.textContent = result.message;
      return;
    }

    const due = formatDate(result.complaint.dueDate);
    requireElement("[data-receipt-lead]", HTMLElement).textContent = result.emailed
      ? `Tu hoja N.° ${result.complaint.number} quedó registrada. Te enviamos una copia a ${result.complaint.email}. Te responderemos a más tardar el ${due}.`
      : `Tu hoja N.° ${result.complaint.number} quedó registrada. Te responderemos a más tardar el ${due}. Guarda o imprime esta constancia: es tu copia.`;
    requireElement("[data-receipt-sheet]", HTMLElement).replaceChildren(createComplaintSheet(result.complaint, result.provider));
    form.hidden = true;
    receipt.hidden = false;
    receipt.focus();
    receipt.scrollIntoView({ block: "start" });
  });
}
