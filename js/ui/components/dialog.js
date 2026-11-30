// @ts-check

/**
 * @file Comportamiento común de los <dialog> modales.
 * Responsabilidad única: abrir y cerrar diálogos con animación de salida y
 * cierre al pulsar fuera.
 *
 * <dialog> + showModal() ya resuelven lo difícil: atrapan el foco, lo devuelven al
 * cerrar, cierran con Escape y vuelven inerte el resto de la página.
 */

/**
 * Abre un diálogo de forma modal si no lo está ya.
 * @param {HTMLDialogElement} dialog
 * @returns {void}
 */
export function openDialog(dialog) {
  // Si se estaba cerrando (animación de salida en curso), quitar la marca cancela ese cierre.
  delete dialog.dataset.closing;
  if (dialog.open) {
    return;
  }
  dialog.showModal();
}

/**
 * Cierra con animación. El CSS anima `[data-closing]`; si el usuario pidió
 * reducir el movimiento no hay animación y se cierra al instante.
 * @param {HTMLDialogElement} dialog
 * @returns {void}
 */
export function closeDialog(dialog) {
  if (!dialog.open || dialog.dataset.closing === "true") {
    return;
  }

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) {
    dialog.close();
    return;
  }

  dialog.dataset.closing = "true";

  const finish = () => {
    dialog.removeEventListener("animationend", onAnimationEnd);
    // Si mientras tanto se volvió a abrir (openDialog quitó la marca), ya no hay que cerrar.
    if (!dialog.open || dialog.dataset.closing !== "true") {
      return;
    }
    delete dialog.dataset.closing;
    dialog.close();
  };

  /** @param {AnimationEvent} event */
  const onAnimationEnd = (event) => {
    // Solo la animación del propio diálogo: las de su contenido también llegan aquí.
    if (event.target === dialog) {
      finish();
    }
  };

  dialog.addEventListener("animationend", onAnimationEnd);
  // Respaldo por si la animación no llega a dispararse.
  setTimeout(finish, 320);
}

/**
 * Conecta el cierre por botón [data-dialog-close], por clic en el fondo y por
 * Escape (este último con animación en lugar del cierre seco nativo).
 * @param {HTMLDialogElement} dialog
 * @returns {void}
 */
export function wireDialogDismiss(dialog) {
  dialog.addEventListener("click", (event) => {
    const target = event.target;

    if (target instanceof Element && target.closest("[data-dialog-close]") !== null) {
      closeDialog(dialog);
      return;
    }

    // Un clic cuyo destino es el propio <dialog> cae en el fondo (::backdrop),
    // porque el contenido siempre está dentro de un hijo.
    if (target === dialog) {
      closeDialog(dialog);
    }
  });

  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeDialog(dialog);
  });
}
