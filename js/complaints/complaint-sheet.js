// @ts-check

/**
 * @file Hoja de reclamación dibujada en pantalla.
 * Responsabilidad única: convertir las secciones de una hoja
 * (complaintSections) en una lista de definiciones legible e imprimible. La
 * usan la constancia que recibe el consumidor y el panel.
 */

import { el } from "../lib/dom.js";
import { LEGAL_NOTES, RECEIPT_NOTE, complaintSections } from "../domain/complaint.js";

/** @typedef {import("../domain/complaint.js").Complaint} Complaint */
/** @typedef {import("../domain/complaint.js").ProviderInfo} ProviderInfo */

/**
 * @param {Complaint} complaint
 * @param {ProviderInfo} provider
 * @param {{ includeNotes?: boolean }} [options]
 * @returns {HTMLElement}
 */
export function createComplaintSheet(complaint, provider, options = {}) {
  const sections = complaintSections(complaint, provider).map((section) => el("section", { className: "sheet__section" }, [
    el("h3", { className: "sheet__title", text: section.title }),
    el("dl", { className: "sheet__rows" }, section.rows.flatMap(([label, value]) => [
      el("dt", { text: label }),
      el("dd", { text: value }),
    ])),
  ]));
  const notes = options.includeNotes === false
    ? []
    : [el("ul", { className: "sheet__notes" }, [...LEGAL_NOTES, RECEIPT_NOTE].map((note) => el("li", { text: note })))];
  return el("article", { className: "sheet" }, [...sections, ...notes]);
}
