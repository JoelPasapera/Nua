// @ts-check

/**
 * @file Punto de entrada de la página del Libro de Reclamaciones.
 * Responsabilidad única: mostrar los datos del proveedor (de data/tienda.json)
 * y arrancar el formulario.
 */

import { el, requireElement } from "../lib/dom.js";
import { loadStoreSettings } from "../data/store-settings.js";
import { initComplaintForm } from "./complaint-form.js";

/**
 * Rellena el recuadro «Datos del proveedor».
 * @returns {Promise<void>}
 */
async function showProvider() {
  const settings = await loadStoreSettings("data/tienda.json");
  const list = requireElement("[data-provider]", HTMLElement);
  /** @type {[string, string][]} */
  const rows = [
    ["Razón social", settings.legal.businessName],
    ["Nombre comercial", "Núa"],
    ["RUC", settings.legal.ruc],
    ["Dirección", settings.legal.address],
  ];
  list.replaceChildren(...rows
    .filter(([, value]) => value !== "")
    .map(([label, value]) => el("div", {}, [el("dt", { text: label }), el("dd", { text: value })])));
}

initComplaintForm();
void showProvider();
