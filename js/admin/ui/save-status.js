// @ts-check

/**
 * @file Estado de guardado de la cabecera.
 * Responsabilidad única: mostrar si hay cambios sin publicar, el progreso de
 * la acción en curso y bloquear los botones de guardar mientras tanto.
 * Lo comparten la publicación en GitHub y el guardado en carpeta o ZIP, para
 * que nunca corran dos guardados a la vez.
 */

import { requireElement } from "../../lib/dom.js";

/** @typedef {import("../admin-state.js").AdminStore} AdminStore */

/**
 * @typedef {Object} SaveStatus
 * @property {(text: string) => void} start   Bloquea los botones y muestra el progreso.
 * @property {(text: string) => void} progress
 * @property {() => void} finish              Desbloquea y vuelve al estado normal.
 * @property {() => boolean} isBusy
 */

const TIME = new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit" });

/**
 * @param {AdminStore} admin
 * @returns {SaveStatus}
 */
export function createSaveStatus(admin) {
  const status = requireElement("[data-save-status]", HTMLElement);
  let busy = false;

  /** @param {boolean} disabled */
  function setButtonsDisabled(disabled) {
    for (const button of document.querySelectorAll("[data-save-action]")) {
      if (button instanceof HTMLButtonElement) {
        button.disabled = disabled;
      }
    }
  }

  function render() {
    const state = admin.store.getState();
    status.dataset.state = state.dirty ? "dirty" : "clean";
    if (state.dirty) {
      status.textContent = "Cambios sin publicar";
    } else if (state.savedAt !== null) {
      status.textContent = `Guardado a las ${TIME.format(new Date(state.savedAt))}`;
    } else {
      status.textContent = "Sin cambios";
    }
  }

  admin.store.select((state) => ({ dirty: state.dirty, savedAt: state.savedAt }), () => {
    if (!busy) {
      render();
    }
  }, { shallow: true });
  render();

  return {
    start(text) {
      busy = true;
      setButtonsDisabled(true);
      status.dataset.state = "busy";
      status.textContent = text;
    },
    progress(text) {
      status.textContent = text;
    },
    finish() {
      busy = false;
      setButtonsDisabled(false);
      render();
    },
    isBusy() {
      return busy;
    },
  };
}
