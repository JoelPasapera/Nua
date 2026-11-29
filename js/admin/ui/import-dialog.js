// @ts-check

/**
 * @file Diálogo «Excel: importar o descargar».
 * Responsabilidad única: descargar el catálogo como .xlsx y subir una hoja
 * (.xlsx o .csv): mostrar las columnas reconocidas (corregibles), la vista
 * previa de lo que cambia, y aplicarlo con opción de deshacer.
 */

import { el, requireElement } from "../../lib/dom.js";
import { pluralize } from "../../lib/format.js";
import { readXlsx } from "../import/xlsx-reader.js";
import { parseCsv } from "../import/csv-reader.js";
import { writeXlsx } from "../import/xlsx-writer.js";
import { MONEY_COLUMNS, SHEET_WIDTHS, catalogRows } from "../import/catalog-sheet.js";
import { FIELDS, FIELD_LABELS, applyImport, detectColumns, findHeaderRow, planImport } from "../import/import-plan.js";

/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../../ui/toast.js").Toaster} Toaster */
/** @typedef {import("../import/import-plan.js").ColumnMapping} ColumnMapping */
/** @typedef {import("../import/import-plan.js").ImportPlan} ImportPlan */

/** Archivos más grandes que esto no parecen una lista de precios. */
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const PREVIEW_LIMIT = 30;

/**
 * @param {Blob} blob
 * @param {string} filename
 */
function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = el("a", { attrs: { href: url, download: filename } });
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/**
 * Lee el archivo como tabla, según su extensión.
 * @param {File} file
 * @returns {Promise<string[][]>}
 */
async function readTable(file) {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error("El archivo es demasiado grande para una lista de productos.");
  }
  const name = file.name.toLowerCase();
  if (name.endsWith(".csv") || name.endsWith(".txt")) {
    return parseCsv(await file.text());
  }
  if (name.endsWith(".xls")) {
    throw new Error("Es un Excel antiguo (.xls). Ábrelo en Excel y guárdalo como «Libro de Excel (.xlsx)».");
  }
  return readXlsx(new Uint8Array(await file.arrayBuffer()));
}

/**
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @returns {void}
 */
function openImportDialog(admin, toast) {
  const state = admin.store.getState();

  /* ---- Descargar ---- */
  const exportButton = el("button", { className: "button button--ghost", text: "Descargar mi catálogo en Excel", attrs: { type: "button" } });
  exportButton.addEventListener("click", () => {
    const current = admin.store.getState();
    void writeXlsx(catalogRows(current.products, current.categories), { sheetName: "Productos", widths: SHEET_WIDTHS, moneyColumns: MONEY_COLUMNS })
      .then((blob) => download(blob, `catalogo-nua-${new Date().toISOString().slice(0, 10)}.xlsx`));
  });

  /* ---- Subir ---- */
  const fileInput = el("input", { attrs: { id: "import-file", type: "file", accept: ".xlsx,.csv,.txt", hidden: true } });
  const fileLabel = el("label", { className: "button", text: "Elegir archivo (.xlsx o .csv)", attrs: { for: "import-file" } });
  const fileName = el("span", { className: "field__optional" });
  const createNew = el("input", { attrs: { type: "checkbox", checked: true } });
  const fallback = el("select", { className: "input", attrs: { id: "import-fallback" } },
    state.categories.filter((category) => !state.categories.some((other) => other.parent === category.id))
      .map((category) => el("option", { text: category.name, attrs: { value: category.id } })));
  const mappingArea = el("div", { className: "import-mapping" });
  const summary = el("p", { className: "bulk-summary", attrs: { role: "status", "aria-live": "polite" } });
  const details = el("div", { className: "import-details" });
  const apply = el("button", { className: "button", text: "Aplicar", attrs: { type: "submit", disabled: true } });

  const form = el("form", { className: "admin-confirm__body", attrs: { method: "dialog" } }, [
    el("h2", { className: "admin-confirm__title", text: "Excel: importar o descargar", attrs: { id: "import-title" } }),

    el("h3", { className: "settings__group", text: "1. Descargar" }),
    el("p", { className: "field__optional", text: "Baja tu catálogo, cambia precios, stock u ofertas en Excel y súbelo abajo. Así se editan muchos productos de una vez." }),
    exportButton,

    el("h3", { className: "settings__group", text: "2. Subir" }),
    el("p", { className: "field__optional", text: "Sirve tu hoja o la lista de un proveedor. Se reconocen columnas como Código, Nombre, Precio, Precio anterior, Oferta hasta, Stock, Categoría y Marca. Los productos se emparejan por código o, si no hay, por nombre." }),
    el("div", { className: "import-file" }, [fileLabel, fileInput, fileName]),
    mappingArea,
    el("label", { className: "settings-toggle" }, [createNew, el("span", {}, [
      el("strong", { text: "Crear productos nuevos" }),
      el("span", { className: "field__optional", text: "Para las filas que no existan en el catálogo. Llegan sin foto: súbesela antes de publicar." }),
    ])]),
    el("label", { className: "field" }, [el("span", { className: "field__label", text: "Categoría de los nuevos sin categoría reconocida" }), fallback]),

    summary,
    details,
    el("div", { className: "admin-confirm__actions" }, [
      el("button", { className: "button button--ghost", text: "Cerrar", attrs: { type: "button", value: "cancel" } }),
      apply,
    ]),
  ]);

  const dialog = el("dialog", { className: "dialog admin-confirm admin-confirm--wide", attrs: { "aria-labelledby": "import-title" } }, [form]);

  /** Tabla leída y dónde empiezan los datos. */
  /** @type {{ rows: string[][], headerRow: number, headers: string[], mapping: ColumnMapping } | null} */
  let sheet = null;
  /** @type {ImportPlan | null} */
  let plan = null;

  /** Selectores para corregir qué columna es cada dato. */
  function renderMapping() {
    if (sheet === null) {
      mappingArea.replaceChildren();
      return;
    }
    const current = sheet;
    mappingArea.replaceChildren(
      el("p", { className: "field__label", text: "Columnas reconocidas (corrígelas si hace falta):" }),
      el("div", { className: "import-mapping__grid" }, FIELDS.map((field) => {
        const select = el("select", { className: "input", attrs: { "aria-label": FIELD_LABELS[field] } }, [
          el("option", { text: "— No está —", attrs: { value: "-1" } }),
          ...current.headers.map((header, index) => el("option", {
            text: header === "" ? `Columna ${index + 1}` : header,
            attrs: { value: String(index), selected: current.mapping[field] === index },
          })),
        ]);
        select.addEventListener("change", () => {
          current.mapping[field] = Number(select.value);
          refresh();
        });
        return el("label", { className: "import-mapping__item" }, [el("span", { text: FIELD_LABELS[field] }), select]);
      })),
    );
  }

  /** Recalcula el plan y pinta el resumen. */
  function refresh() {
    if (sheet === null) {
      return;
    }
    if (sheet.mapping.name === -1 && sheet.mapping.code === -1) {
      plan = null;
      summary.textContent = "Indica qué columna tiene el nombre (o el código) de los productos.";
      details.replaceChildren();
      apply.disabled = true;
      return;
    }
    const current = admin.store.getState();
    const dataRows = sheet.rows.slice(sheet.headerRow + 1);
    plan = planImport(dataRows, sheet.headerRow + 2, sheet.mapping, current.products, current.categories, {
      createNew: createNew.checked,
      fallbackCategory: fallback.value,
    });

    const parts = [
      pluralize(plan.updates.length, "producto se actualiza", "productos se actualizan"),
      pluralize(plan.creations.length, "producto nuevo", "productos nuevos"),
    ];
    if (plan.unchanged > 0) {
      parts.push(`${plan.unchanged} sin cambios`);
    }
    if (plan.skipped.length > 0) {
      parts.push(pluralize(plan.skipped.length, "fila ignorada", "filas ignoradas"));
    }
    summary.textContent = `${parts.join(" · ")}.`;

    /**
     * @param {string} title
     * @param {HTMLElement[]} items
     * @param {number} total
     * @param {boolean} open
     */
    const block = (title, items, total, open) => (total === 0 ? null : el("details", { className: "import-block", attrs: { open } }, [
      el("summary", { text: `${title} (${total})` }),
      el("ul", { className: "bulk-preview" }, [
        ...items.slice(0, PREVIEW_LIMIT),
        total > PREVIEW_LIMIT ? el("li", { className: "bulk-preview__more", text: `Y ${total - PREVIEW_LIMIT} más.` }) : el("li", { attrs: { hidden: true } }),
      ]),
    ]));

    details.replaceChildren(...[
      block("Se actualizan", plan.updates.map((update) => el("li", { className: "bulk-preview__item" }, [
        el("span", { className: "bulk-preview__name", text: update.name }),
        el("span", { className: "bulk-preview__prices mono", text: update.changes.map((change) => `${FIELD_LABELS[change.field]}: ${change.before} → ${change.after}`).join(" · ") }),
      ])), plan.updates.length, true),
      block("Nuevos (sin foto)", plan.creations.map((creation) => el("li", { className: "bulk-preview__item" }, [
        el("span", { className: "bulk-preview__name", text: creation.name }),
        el("span", { className: "bulk-preview__prices mono", text: `S/ ${((creation.fields.price ?? 0) / 100).toFixed(2)} · stock ${creation.fields.stock ?? 0}${creation.categoryGuessed ? " · categoría de respaldo" : ""}` }),
      ])), plan.creations.length, false),
      block("Filas ignoradas", plan.skipped.map((skip) => el("li", { className: "bulk-preview__item", text: `Fila ${skip.row}: ${skip.reason}` })), plan.skipped.length, false),
    ].filter((node) => node !== null));

    apply.disabled = plan.updates.length + plan.creations.length === 0;
  }

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    if (file === undefined) {
      return;
    }
    fileName.textContent = file.name;
    summary.textContent = "Leyendo…";
    void readTable(file)
      .then((rows) => {
        const headerRow = findHeaderRow(rows);
        if (headerRow === -1) {
          sheet = null;
          renderMapping();
          summary.textContent = "No encontré los encabezados: la hoja debe tener una fila con títulos como «Nombre» y «Precio».";
          details.replaceChildren();
          apply.disabled = true;
          return;
        }
        const headers = rows[headerRow];
        sheet = { rows, headerRow, headers, mapping: detectColumns(headers) };
        renderMapping();
        refresh();
      })
      .catch((error) => {
        sheet = null;
        summary.textContent = error instanceof Error ? error.message : String(error);
        apply.disabled = true;
      });
  });
  createNew.addEventListener("change", refresh);
  fallback.addEventListener("change", refresh);

  form.querySelector('button[value="cancel"]')?.addEventListener("click", () => dialog.close());
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (plan === null) {
      return;
    }
    const applied = plan;
    const previous = admin.replaceProducts(applyImport(admin.store.getState().products, applied));
    dialog.close();
    const created = applied.creations.length;
    const photoNote = created > 0 ? ` Los ${created} nuevos necesitan foto antes de publicar.` : "";
    toast.show(`Importado: ${pluralize(applied.updates.length, "actualizado", "actualizados")}, ${pluralize(created, "nuevo", "nuevos")}.${photoNote}`, {
      tone: "success",
      durationMs: 12000,
      action: { label: "Deshacer", onClick: () => admin.replaceProducts(previous) },
    });
  });
  dialog.addEventListener("close", () => dialog.remove());

  document.body.appendChild(dialog);
  dialog.showModal();
}

/**
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @returns {void}
 */
export function initImportExport(admin, toast) {
  const button = requireElement("[data-import-excel]", HTMLButtonElement);
  button.addEventListener("click", () => openImportDialog(admin, toast));
}
