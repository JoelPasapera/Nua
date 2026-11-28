// @ts-check

/**
 * @file Avisos breves (toasts).
 * Responsabilidad única: mostrar mensajes no bloqueantes con una acción opcional.
 * La región tiene aria-live="polite": los lectores de pantalla los anuncian sin
 * interrumpir.
 */

import { el, requireElement } from "../lib/dom.js";

/**
 * @typedef {Object} ToastOptions
 * @property {{ label: string, onClick: () => void }} [action]
 * @property {"neutral" | "success" | "warning"} [tone]
 * @property {number} [durationMs]
 */

/**
 * @typedef {Object} Toaster
 * @property {(message: string, options?: ToastOptions) => void} show
 */

/** Máximo de avisos visibles a la vez: los más antiguos se retiran. */
const MAX_VISIBLE = 3;
const DEFAULT_DURATION_MS = 4200;

/**
 * @returns {Toaster}
 */
export function initToaster() {
  const region = requireElement("[data-toast-region]", HTMLElement);

  /** @param {HTMLElement} toast */
  function dismiss(toast) {
    if (!toast.isConnected) {
      return;
    }
    toast.dataset.leaving = "true";
    // Se espera a la transición de salida; si no hay animación, se quita igual.
    const remove = () => toast.remove();
    toast.addEventListener("transitionend", remove, { once: true });
    setTimeout(remove, 400);
  }

  /**
   * @param {string} message
   * @param {ToastOptions} [options]
   */
  function show(message, options = {}) {
    const toast = el("div", { className: "toast", dataset: { tone: options.tone ?? "neutral" } }, [
      el("p", { className: "toast__message", text: message }),
    ]);

    if (options.action !== undefined) {
      const { label, onClick } = options.action;
      toast.appendChild(
        el("button", {
          className: "toast__action",
          text: label,
          attrs: { type: "button" },
          on: {
            click: () => {
              onClick();
              dismiss(toast);
            },
          },
        }),
      );
    }

    region.appendChild(toast);

    while (region.children.length > MAX_VISIBLE) {
      const oldest = region.firstElementChild;
      if (oldest instanceof HTMLElement) {
        oldest.remove();
      }
    }

    // El temporizador se pausa mientras el cursor o el foco están en el aviso.
    let timer = setTimeout(() => dismiss(toast), options.durationMs ?? DEFAULT_DURATION_MS);
    const pause = () => clearTimeout(timer);
    const resume = () => {
      timer = setTimeout(() => dismiss(toast), 1800);
    };
    toast.addEventListener("pointerenter", pause);
    toast.addEventListener("pointerleave", resume);
    toast.addEventListener("focusin", pause);
    toast.addEventListener("focusout", resume);
  }

  return { show };
}
