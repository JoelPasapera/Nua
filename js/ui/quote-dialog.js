// @ts-check

/**
 * @file «Cotización en PDF» dentro de «Mi lista».
 * Responsabilidad única: pedir (opcionalmente) el nombre y el documento del
 * cliente, generar la cotización y entregarla: descargarla, abrirla para
 * imprimir o compartirla (en el celular, por ejemplo a WhatsApp).
 */

import { el } from "../lib/dom.js";
import { closeDialog, openDialog, wireDialogDismiss } from "./components/dialog.js";
import { createQuotePdf } from "../quote/quote-pdf.js";

/** @typedef {import("../types.js").ResolvedCartLine} ResolvedCartLine */
/** @typedef {import("../data/store-settings.js").StoreSettings} StoreSettings */
/** @typedef {import("./toast.js").Toaster} Toaster */

/** Datos del cliente recordados en este navegador. */
const CLIENT_KEY = "nua:v2:quote-client";

/**
 * @typedef {Object} QuoteDialogOptions
 * @property {StoreSettings} settings
 * @property {() => readonly ResolvedCartLine[]} getLines
 * @property {() => string} getReference
 * @property {Toaster} toast
 */

/**
 * @returns {{ name: string, document: string }}
 */
function readClient() {
  try {
    const saved = JSON.parse(localStorage.getItem(CLIENT_KEY) ?? "{}");
    return { name: typeof saved.name === "string" ? saved.name : "", document: typeof saved.document === "string" ? saved.document : "" };
  } catch {
    return { name: "", document: "" };
  }
}

/**
 * @param {{ name: string, document: string }} client
 */
function saveClient(client) {
  try {
    localStorage.setItem(CLIENT_KEY, JSON.stringify(client));
  } catch {
    // Sin almacenamiento: se pedirán de nuevo la próxima vez.
  }
}

/**
 * ¿El navegador puede compartir archivos (menú «Compartir» del celular)?
 * @returns {boolean}
 */
function canShareFiles() {
  if (typeof navigator.canShare !== "function") {
    return false;
  }
  try {
    return navigator.canShare({ files: [new File(["x"], "x.pdf", { type: "application/pdf" })] });
  } catch {
    return false;
  }
}

/**
 * Descarga un archivo.
 * @param {File} file
 */
function download(file) {
  const url = URL.createObjectURL(file);
  const link = el("a", { attrs: { href: url, download: file.name } });
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * @param {QuoteDialogOptions} options
 * @returns {{ open: () => void }}
 */
export function createQuoteDialog(options) {
  const { settings, getLines, getReference, toast } = options;

  const nameInput = el("input", { className: "input", attrs: { id: "quote-name", type: "text", autocomplete: "organization", maxlength: 120, placeholder: "Ej.: Bodega Santa Rosa" } });
  const documentInput = el("input", { className: "input", attrs: { id: "quote-document", type: "text", inputmode: "numeric", autocomplete: "off", maxlength: 15, placeholder: "RUC o DNI" } });
  const status = el("p", { className: "quote__status", attrs: { role: "status" } });

  const downloadButton = el("button", { className: "button button--large", text: "Descargar PDF", attrs: { type: "button" } });
  const printButton = el("button", { className: "button button--ghost button--large", text: "Abrir para imprimir", attrs: { type: "button" } });
  const shareButton = canShareFiles()
    ? el("button", { className: "button button--ghost button--large", text: "Compartir PDF", attrs: { type: "button" } })
    : null;
  const buttons = [downloadButton, printButton, shareButton].filter((button) => button !== null);

  const dialog = el("dialog", { className: "dialog yape quote", attrs: { "aria-labelledby": "quote-title" } }, [
    el("div", { className: "yape__body" }, [
      el("header", { className: "yape__head" }, [
        el("h2", { className: "yape__title", text: "Cotización en PDF", attrs: { id: "quote-title" } }),
        el("button", { className: "icon-button", text: "×", attrs: { type: "button", "aria-label": "Cerrar" }, dataset: { dialogClose: "" } }),
      ]),
      el("p", { className: "quote__lead", text: "Una cotización con los datos de la tienda, tus productos, precios y total, lista para imprimir o enviar." }),
      el("div", { className: "field" }, [
        el("label", { className: "field__label", text: "Nombre o razón social", attrs: { for: "quote-name" } }),
        nameInput,
      ]),
      el("div", { className: "field" }, [
        el("label", { className: "field__label", text: "RUC o DNI", attrs: { for: "quote-document" } }),
        documentInput,
        el("span", { className: "field__optional", text: "Opcional. Si los dejas en blanco, la cotización trae líneas para llenarlos a mano." }),
      ]),
      el("div", { className: "quote__actions" }, buttons),
      status,
    ]),
  ]);

  /**
   * Genera el PDF con los datos del formulario.
   * @returns {Promise<File | null>}
   */
  async function generate() {
    const lines = getLines();
    if (lines.length === 0) {
      toast.show("Tu lista está vacía.", { tone: "warning" });
      return null;
    }
    const client = { name: nameInput.value.trim(), document: documentInput.value.trim() };
    saveClient(client);
    status.textContent = "Preparando la cotización…";
    for (const button of buttons) {
      button.disabled = true;
    }
    try {
      return await createQuotePdf(lines, settings, client, getReference());
    } catch {
      toast.show("No se pudo preparar la cotización. Inténtalo de nuevo.", { tone: "warning" });
      return null;
    } finally {
      status.textContent = "";
      for (const button of buttons) {
        button.disabled = false;
      }
    }
  }

  downloadButton.addEventListener("click", async () => {
    const file = await generate();
    if (file !== null) {
      download(file);
      // Primero se cierra: el aviso sale en «Mi lista», que es lo que queda a la vista.
      closeDialog(dialog);
      toast.show("Cotización descargada.", { tone: "success" });
    }
  });

  printButton.addEventListener("click", async () => {
    // La pestaña se abre ya (dentro del clic), si no el navegador la bloquea.
    const tab = window.open("", "_blank");
    const file = await generate();
    if (file === null) {
      tab?.close();
      return;
    }
    if (tab === null) {
      download(file);
      return;
    }
    const url = URL.createObjectURL(file);
    tab.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
    closeDialog(dialog);
  });

  shareButton?.addEventListener("click", async () => {
    const file = await generate();
    if (file === null) {
      return;
    }
    try {
      await navigator.share({ files: [file], title: file.name });
      closeDialog(dialog);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        download(file);
      }
    }
  });

  wireDialogDismiss(dialog);
  document.body.appendChild(dialog);

  return {
    open() {
      const saved = readClient();
      nameInput.value = saved.name;
      documentInput.value = saved.document;
      openDialog(dialog);
    },
  };
}
