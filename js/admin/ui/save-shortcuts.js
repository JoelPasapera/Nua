// @ts-check

/**
 * @file Atajos de guardado.
 * Responsabilidad única: Ctrl/Cmd + S guarda, y el navegador avisa antes de
 * cerrar la pestaña si quedan cambios sin publicar.
 */

/** @typedef {import("../admin-state.js").AdminStore} AdminStore */

/**
 * @param {AdminStore} admin
 * @param {() => Promise<void>} save  Acción preferida en este momento.
 * @returns {void}
 */
export function initSaveShortcuts(admin, save) {
  document.addEventListener("keydown", (event) => {
    const isSaveCombo = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s";
    if (isSaveCombo) {
      event.preventDefault();
      void save();
    }
  });

  window.addEventListener("beforeunload", (event) => {
    if (admin.store.getState().dirty) {
      event.preventDefault();
    }
  });
}
