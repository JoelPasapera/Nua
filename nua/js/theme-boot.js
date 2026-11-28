// @ts-check

/**
 * @file Aplica el tema guardado antes del primer pintado.
 * Responsabilidad única: leer la preferencia y fijar data-theme en <html>.
 * Es un script clásico (no módulo) para que se ejecute de forma síncrona en <head>;
 * el resto de la gestión del tema vive en js/ui/theme-toggle.js.
 */
(function applyStoredTheme() {
  /** @type {string} */
  let theme = "light";

  try {
    const raw = localStorage.getItem("nua:v1:theme");
    if (raw !== null) {
      theme = JSON.parse(raw);
    } else if (matchMedia("(prefers-color-scheme: dark)").matches) {
      theme = "dark";
    }
  } catch {
    // Sin acceso a localStorage (modo privado estricto): se queda el tema claro.
  }

  if (theme === "dark" || theme === "light") {
    document.documentElement.dataset.theme = theme;
  }
})();
