// @ts-check

/**
 * @file Buscador con sugerencias (patrón combobox de ARIA).
 * Responsabilidad única: traducir lo que se escribe en la consulta del catálogo
 * y ofrecer atajos directos a productos.
 *
 * Teclado: ↓/↑ recorren sugerencias, Enter abre la marcada, Escape cierra la
 * lista (y si ya está cerrada, borra el texto). La tecla "/" enfoca el buscador.
 */

import { el, requireElement, replaceChildren } from "../lib/dom.js";
import { debounce } from "../lib/debounce.js";
import { createProductImage } from "./components/product-image.js";
import { shownPriceText } from "../domain/line-price.js";
import { formatMoney } from "../lib/format.js";

/** @typedef {import("../types.js").Product} Product */

const MAX_SUGGESTIONS = 6;
const TYPING_DELAY_MS = 140;

/**
 * @param {import("../state/context.js").AppContext} ctx
 * @returns {void}
 */
export function initSearchBox(ctx) {
  const form = requireElement("[data-search]", HTMLFormElement);
  const input = requireElement("[data-search-input]", HTMLInputElement);
  const list = requireElement("[data-search-list]", HTMLUListElement);

  /** @type {Product[]} */
  let suggestions = [];
  let activeIndex = -1;

  /* ---------------------------- Sugerencias ---------------------------- */

  /**
   * Mejores productos para el texto, por puntuación de búsqueda.
   * @param {string} text
   * @returns {Product[]}
   */
  function findSuggestions(text) {
    const scores = ctx.searchIndex.search(text);
    if (scores === null) {
      return [];
    }

    return [...scores.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_SUGGESTIONS)
      .map(([id]) => ctx.repository.byId.get(id))
      .filter(/** @returns {product is Product} */ (product) => product !== undefined);
  }

  /**
   * @param {Product} product
   * @param {number} index
   * @returns {HTMLLIElement}
   */
  function createOption(product, index) {
    const category = ctx.repository.categoryPath(product.category).join(" › ");

    return el(
      "li",
      {
        className: "search__option",
        attrs: { id: `search-option-${index}`, role: "option", "aria-selected": "false" },
        dataset: { index: String(index) },
      },
      [
        el("span", { className: "search__option-art" }, [createProductImage(product.thumbnail, { size: 96 })]),
        el("span", { className: "search__option-text" }, [
          el("span", { className: "search__option-name", text: product.name }),
          el("span", { className: "search__option-meta", text: `${product.brand}, en ${category}` }),
        ]),
        el("span", { className: "search__option-price mono", text: shownPriceText(product, formatMoney) }),
      ],
    );
  }

  function renderList() {
    const isOpen = suggestions.length > 0 && document.activeElement === input;

    replaceChildren(list, suggestions.map(createOption));
    list.hidden = !isOpen;
    input.setAttribute("aria-expanded", String(isOpen));
    highlight(-1);
  }

  /** @param {number} index */
  function highlight(index) {
    activeIndex = index;

    for (const option of list.children) {
      const isActive = option instanceof HTMLElement && option.dataset.index === String(index);
      option.setAttribute("aria-selected", String(isActive));
      if (isActive) {
        option.scrollIntoView({ block: "nearest" });
      }
    }

    if (index >= 0) {
      input.setAttribute("aria-activedescendant", `search-option-${index}`);
    } else {
      input.removeAttribute("aria-activedescendant");
    }
  }

  function closeList() {
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    highlight(-1);
  }

  /** @param {number} index */
  function chooseSuggestion(index) {
    const product = suggestions[index];
    if (product === undefined) {
      return;
    }
    closeList();
    ctx.navigator.openProduct(product.slug);
  }

  /* ---------------------------- Eventos ---------------------------- */

  const applyText = debounce(
    /** @param {string} text */
    (text) => {
      ctx.actions.setText(text);
      suggestions = findSuggestions(text);
      renderList();
    },
    TYPING_DELAY_MS,
  );

  input.addEventListener("input", () => applyText(input.value));

  input.addEventListener("focus", () => {
    if (suggestions.length > 0) {
      renderList();
    }
  });

  // Se cierra con un pequeño retraso para que el clic en una opción llegue antes.
  input.addEventListener("blur", () => {
    setTimeout(closeList, 120);
  });

  input.addEventListener("keydown", (event) => {
    const count = suggestions.length;

    if (event.key === "ArrowDown" && count > 0) {
      event.preventDefault();
      if (list.hidden) {
        renderList();
      }
      highlight((activeIndex + 1) % count);
      return;
    }

    if (event.key === "ArrowUp" && count > 0) {
      event.preventDefault();
      highlight(activeIndex <= 0 ? count - 1 : activeIndex - 1);
      return;
    }

    if (event.key === "Escape") {
      if (!list.hidden) {
        event.preventDefault();
        closeList();
        return;
      }
      if (input.value !== "") {
        event.preventDefault();
        input.value = "";
        applyText.cancel();
        applyText("");
      }
    }
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    if (activeIndex >= 0) {
      chooseSuggestion(activeIndex);
      return;
    }

    // Enter sin sugerencia marcada: aplica ya (sin esperar al retardo) y lleva al catálogo.
    applyText.cancel();
    ctx.actions.setText(input.value);
    closeList();
    if (ctx.store.getState().route.name === "product") {
      ctx.navigator.closeProduct();
    }
    document.getElementById("catalog-title")?.closest("section")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // pointerdown (no click) para adelantarse al blur del campo.
  list.addEventListener("pointerdown", (event) => {
    const target = event.target;
    const option = target instanceof Element ? target.closest("[role='option']") : null;
    if (option instanceof HTMLElement) {
      event.preventDefault();
      chooseSuggestion(Number(option.dataset.index));
    }
  });

  // "/" enfoca el buscador desde cualquier parte, salvo si ya se escribe en un campo.
  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const typing = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
    if (event.key === "/" && !typing && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      input.focus();
      input.select();
    }
  });

  // Si el texto cambia desde fuera (URL, "Limpiar"), el campo lo refleja.
  ctx.store.select(
    (state) => state.query.text,
    (text) => {
      if (input.value !== text && document.activeElement !== input) {
        input.value = text;
      }
    },
  );
}
