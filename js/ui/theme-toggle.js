// @ts-check

/**
 * @file Cambio de tema claro / oscuro.
 * Responsabilidad única: reflejar state.theme en <html data-theme> y en el botón.
 * El tema inicial lo aplica antes de pintar js/theme-boot.js.
 */

import { findElement } from "../lib/dom.js";

/**
 * @param {import("../state/context.js").AppContext} ctx
 * @returns {void}
 */
export function initThemeToggle(ctx) {
  const button = findElement("[data-theme-toggle]", HTMLButtonElement);
  const label = findElement("[data-theme-label]", HTMLElement);

  ctx.store.select(
    (state) => state.theme,
    (theme) => {
      document.documentElement.dataset.theme = theme;
      if (label !== null) {
        label.textContent = theme === "dark" ? "Cambiar a tema claro" : "Cambiar a tema oscuro";
      }
      if (button !== null) {
        button.title = theme === "dark" ? "Tema claro" : "Tema oscuro";
      }
    },
  );

  button?.addEventListener("click", () => {
    const current = ctx.store.getState().theme;
    ctx.actions.setTheme(current === "dark" ? "light" : "dark");
  });
}
