// @ts-check

/**
 * @file Diálogo «Catálogo para enviar».
 * Responsabilidad única: preguntar formato, departamentos, si se enseñan los
 * tipos de cada producto y si entran los agotados; generar el catálogo con el
 * progreso a la vista y descargarlo.
 */

import { el, requireElement } from "../../lib/dom.js";
import { downloadBlob } from "../../lib/download.js";
import { pluralize } from "../../lib/format.js";
import { exportCatalog } from "../catalog-export/catalog-export.js";

/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../../ui/toast.js").Toaster} Toaster */

/**
 * Opción de formato con su explicación.
 * @param {string} value
 * @param {string} title
 * @param {string} hint
 * @param {boolean} checked
 * @returns {HTMLLabelElement}
 */
function formatOption(value, title, hint, checked) {
  return el("label", { className: "settings-toggle" }, [
    el("input", { attrs: { type: "radio", name: "format", value, checked } }),
    el("span", {}, [el("strong", { text: title }), el("span", { className: "field__optional", text: hint })]),
  ]);
}

/**
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @returns {void}
 */
function openExportDialog(admin, toast) {
  const state = admin.store.getState();
  const departments = state.categories.filter((category) => category.parent === undefined);

  const departmentBoxes = departments.map((department) =>
    el("label", { className: "export-department" }, [
      el("input", { attrs: { type: "checkbox", name: "department", value: department.id, checked: true } }),
      department.name,
    ]),
  );
  const soldOut = el("input", { attrs: { type: "checkbox", name: "soldOut" } });
  // Marcado de fábrica: quien reparte el catálogo quiere que se vea todo lo que hay para elegir.
  const showTypes = el("input", { attrs: { type: "checkbox", name: "showTypes", checked: true } });
  const progress = el("p", { className: "field__optional", attrs: { role: "status", "aria-live": "polite" } });
  const submit = el("button", { className: "button", text: "Generar y descargar", attrs: { type: "submit" } });

  const form = el("form", { className: "admin-confirm__body", attrs: { method: "dialog" } }, [
    el("h2", { className: "admin-confirm__title", text: "Catálogo para enviar", attrs: { id: "export-title" } }),
    el("p", { text: "Se arma con tus productos, fotos y precios actuales del panel (incluidos los cambios aún sin publicar)." }),

    el("fieldset", { className: "export-group" }, [
      el("legend", { className: "settings__group", text: "Formato" }),
      formatOption("pdf", "PDF (A4)", "Para mandar por WhatsApp o imprimir. Tocar un producto abre su página en la tienda.", true),
      formatOption("imagenes", "Imágenes para estados y publicaciones", "1080 × 1350, hasta seis productos por imagen, en un ZIP.", false),
    ]),

    el("fieldset", { className: "export-group" }, [
      el("legend", { className: "settings__group", text: "Departamentos" }),
      el("div", { className: "export-departments" }, departmentBoxes),
    ]),

    el("label", { className: "settings-toggle" }, [
      showTypes,
      el("span", {}, [
        el("strong", { text: "Mostrar los tipos de cada producto" }),
        el("span", { className: "field__optional", text: "Un producto con tipos ocupa una fila: su foto principal y, al lado, cada tipo con su foto y su nombre." }),
      ]),
    ]),

    el("label", { className: "settings-toggle" }, [
      soldOut,
      el("span", {}, [el("strong", { text: "Incluir productos agotados" }), el("span", { className: "field__optional", text: "Aparecen con la etiqueta «Agotado»; también los tipos agotados." })]),
    ]),

    progress,
    el("div", { className: "admin-confirm__actions" }, [
      el("button", { className: "button button--ghost", text: "Cerrar", attrs: { type: "button", value: "cancel" } }),
      submit,
    ]),
  ]);

  const dialog = el("dialog", { className: "dialog admin-confirm admin-confirm--wide", attrs: { "aria-labelledby": "export-title" } }, [form]);
  form.querySelector('button[value="cancel"]')?.addEventListener("click", () => dialog.close());

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void generate();
  });

  async function generate() {
    const data = new FormData(form);
    const format = data.get("format") === "imagenes" ? "imagenes" : "pdf";
    const departmentIds = new Set(data.getAll("department").map(String));
    if (departmentIds.size === 0) {
      progress.textContent = "Elige al menos un departamento.";
      return;
    }

    submit.disabled = true;
    progress.textContent = "Preparando…";
    try {
      const current = admin.store.getState();
      const result = await exportCatalog({
        products: current.products,
        categories: current.categories,
        format,
        departmentIds,
        includeSoldOut: soldOut.checked,
        showTypes: showTypes.checked,
        whatsapp: current.settings.whatsapp,
        onProgress: (done, total) => {
          progress.textContent = `Dibujando página ${done} de ${total}…`;
        },
      });
      downloadBlob(result.blob, result.filename);
      progress.textContent = `Listo: ${pluralize(result.products, "producto", "productos")} en ${pluralize(result.pages, format === "pdf" ? "página" : "imagen", format === "pdf" ? "páginas" : "imágenes")}.`;
      toast.show(`Catálogo descargado (${result.filename}).`, { tone: "success" });
    } catch (error) {
      progress.textContent = error instanceof Error ? error.message : String(error);
    } finally {
      submit.disabled = false;
    }
  }

  dialog.addEventListener("close", () => dialog.remove());
  document.body.appendChild(dialog);
  dialog.showModal();
}

/**
 * Conecta el botón de la barra lateral.
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @returns {void}
 */
export function initCatalogExport(admin, toast) {
  const button = requireElement("[data-catalog-export]", HTMLButtonElement);
  button.addEventListener("click", () => openExportDialog(admin, toast));
}
