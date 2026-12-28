// @ts-check

/**
 * @file Botón «Descargar copia en Excel» de los diálogos de pedidos y reclamos.
 * Responsabilidad única: al pulsarlo, pedir los datos a quien los tiene,
 * escribir el libro de Excel y descargarlo; mientras tanto, decir en el propio
 * botón qué está pasando y no dejar pulsarlo dos veces.
 *
 * La copia se arma en el navegador con lo que el servidor entrega al panel:
 * no se sube a ningún sitio.
 */

import { el } from "../../lib/dom.js";
import { downloadBlob } from "../../lib/download.js";
import { writeWorkbook } from "../import/xlsx-writer.js";

/** @typedef {import("../../ui/toast.js").Toaster} Toaster */
/** @typedef {import("../import/xlsx-writer.js").SheetSpec} SheetSpec */

/**
 * Lo que devuelve quien prepara la copia.
 * @typedef {{ ok: true, sheets: SheetSpec[], filename: string, done: string } | { ok: false, message: string }} BackupResult
 *   `done` es la frase que se le dice al dueño cuando el archivo ya se descargó.
 */

/**
 * @typedef {Object} BackupButtonOptions
 * @property {(progress: (text: string) => void) => Promise<BackupResult>} prepare
 *   Lee los datos y arma las hojas. Con `progress` puede ir contando cómo va.
 * @property {Toaster} toast
 */

const LABEL = "Descargar copia en Excel";
const WORKING = "Preparando la copia…";

/** Tiempo de los avisos de la copia: traen una recomendación que hay que alcanzar a leer. */
const TOAST_MS = 10000;

/**
 * @param {BackupButtonOptions} options
 * @returns {HTMLButtonElement}  Empieza oculto: quien lo usa lo muestra cuando hay algo que copiar.
 */
export function createBackupButton(options) {
  const button = el("button", {
    className: "button button--ghost",
    text: LABEL,
    attrs: { type: "button", hidden: true },
    dataset: { backup: "" },
  });

  button.addEventListener("click", async () => {
    button.disabled = true;
    button.textContent = WORKING;
    try {
      const result = await options.prepare((text) => {
        button.textContent = text;
      });
      if (!result.ok) {
        options.toast.show(result.message, { tone: "warning", durationMs: TOAST_MS });
        return;
      }
      downloadBlob(await writeWorkbook(result.sheets), result.filename);
      options.toast.show(result.done, { tone: "success", durationMs: TOAST_MS });
    } catch (error) {
      options.toast.show(`No se pudo preparar la copia: ${error instanceof Error ? error.message : String(error)}`, { tone: "warning", durationMs: TOAST_MS });
    } finally {
      button.disabled = false;
      button.textContent = LABEL;
    }
  });

  return button;
}
