// @ts-check

/**
 * @file Panel de filtros.
 * Responsabilidad única: construir el formulario de filtros a partir del catálogo,
 * traducir sus cambios en acciones y reflejar en él la consulta y los conteos.
 *
 * El formulario se construye una vez; después solo se actualizan valores y
 * conteos, para no perder el foco ni la posición mientras se filtra.
 * En pantallas estrechas el panel es una hoja a pantalla completa.
 */

import { createPriceRangeSlider } from "./components/price-range-slider.js";
import { el, findElement, requireElement } from "../lib/dom.js";
import { debounce } from "../lib/debounce.js";
import { pluralize } from "../lib/format.js";
import { countActiveFilters } from "../domain/catalog-query.js";
import { shownPrice } from "../domain/line-price.js";

/** @typedef {import("../types.js").CatalogQuery} CatalogQuery */
/** @typedef {import("../types.js").CatalogResult} CatalogResult */
/** @typedef {import("../state/context.js").AppContext} AppContext */

const RATING_OPTIONS = Object.freeze([
  { value: 0, label: "Cualquiera" },
  { value: 4, label: "4 estrellas o más" },
  { value: 3, label: "3 estrellas o más" },
]);

/* ---------------------------- Construcción ---------------------------- */

/**
 * Opción (radio o casilla) con su contador.
 * @param {Object} options
 * @param {"radio" | "checkbox"} options.type
 * @param {string} options.name
 * @param {string} options.value
 * @param {string} options.label
 * @param {boolean} [options.withCount]
 * @param {"department" | "child"} [options.level]  Nivel en el árbol de categorías.
 * @returns {HTMLLabelElement}
 */
function createOption({ type, name, value, label, withCount = false, level }) {
  const levelClass = level === undefined ? "" : ` filter-option--${level}`;
  return el("label", { className: `filter-option${levelClass}` }, [
    el("input", { className: type === "radio" ? "radio" : "checkbox", attrs: { type, name, value } }),
    el("span", { className: "filter-option__label", text: label }),
    withCount ? el("span", { className: "filter-option__count mono", dataset: { countFor: `${name}:${value}` } }) : null,
  ]);
}

/**
 * @param {string} legend
 * @param {(HTMLElement | null)[]} children
 * @returns {HTMLFieldSetElement}
 */
function createGroup(legend, children) {
  return el("fieldset", { className: "filter-group" }, [
    el("legend", { className: "filter-group__legend", text: legend }),
    ...children,
  ]);
}

/**
 * Contenido del formulario y el deslizador de precio (que se sincroniza aparte).
 * @param {AppContext} ctx
 * @param {(min: number | null, max: number | null) => void} onSlide
 * @returns {{ elements: HTMLElement[], slider: import("./components/price-range-slider.js").PriceRangeSlider }}
 */
function buildFormContent(ctx, onSlide) {
  const { repository } = ctx;
  const minSoles = repository.priceBounds.min / 100;
  const maxSoles = repository.priceBounds.max / 100;

  // Árbol: cada departamento seguido de sus subcategorías, sangradas.
  const categoryOptions = repository.departments.flatMap((department) => [
    createOption({ type: "radio", name: "category", value: department.id, label: department.name, withCount: true, level: "department" }),
    ...(repository.childrenOf.get(department.id) ?? []).map((child) =>
      createOption({ type: "radio", name: "category", value: child.id, label: child.name, withCount: true, level: "child" }),
    ),
  ]);

  const categories = createGroup("Categoría", [
    createOption({ type: "radio", name: "category", value: "", label: "Todas" }),
    ...categoryOptions,
  ]);

  const brands = createGroup(
    "Marca",
    repository.brands.map((brand) =>
      createOption({ type: "checkbox", name: "brand", value: brand, label: brand, withCount: true }),
    ),
  );

  const slider = createPriceRangeSlider({ prices: repository.products.map((product) => shownPrice(product).cents), onInput: onSlide });

  const price = createGroup("Precio (S/)", [
    slider.element,
    el("div", { className: "price-range" }, [
      el("label", { className: "field field--compact" }, [
        el("span", { className: "field__label", text: "Desde" }),
        el("input", {
          className: "input mono",
          attrs: { type: "number", name: "priceMin", min: 0, step: 1, inputmode: "decimal", placeholder: String(minSoles) },
        }),
      ]),
      el("label", { className: "field field--compact" }, [
        el("span", { className: "field__label", text: "Hasta" }),
        el("input", {
          className: "input mono",
          attrs: { type: "number", name: "priceMax", min: 0, step: 1, inputmode: "decimal", placeholder: String(maxSoles) },
        }),
      ]),
    ]),
  ]);

  // Sin reseñas en el catálogo, «4 estrellas o más» dejaría la tienda vacía: el filtro no se ofrece.
  const rating = repository.hasReviews
    ? createGroup(
      "Valoración",
      RATING_OPTIONS.map((option) =>
        createOption({ type: "radio", name: "minRating", value: String(option.value), label: option.label }),
      ),
    )
    : null;

  const availability = createGroup("Disponibilidad", [
    createOption({ type: "checkbox", name: "inStock", value: "1", label: "Solo con stock" }),
    createOption({ type: "checkbox", name: "onSale", value: "1", label: "En rebaja" }),
    createOption({ type: "checkbox", name: "favoritesOnly", value: "1", label: "Mis favoritos" }),
  ]);

  const mobileApply = el("button", {
    className: "button filters__apply",
    attrs: { type: "button" },
    dataset: { filtersClose: "" },
  });

  /** @type {HTMLElement[]} */
  const elements = [categories, brands, price];
  if (rating !== null) {
    elements.push(rating);
  }
  elements.push(availability, mobileApply);
  return { elements, slider };
}

/* ---------------------------- Lectura de campos ---------------------------- */

/**
 * @param {HTMLFormElement} form
 * @param {string} name
 * @returns {number | null} Céntimos, o null si está vacío o no es válido.
 */
function readPriceField(form, name) {
  const field = form.elements.namedItem(name);
  if (!(field instanceof HTMLInputElement) || field.value.trim() === "") {
    return null;
  }
  const soles = Number(field.value);
  if (!Number.isFinite(soles) || soles < 0) {
    return null;
  }
  return Math.round(soles * 100);
}

/**
 * Escribe un precio (céntimos, o null para vaciar) en una casilla de soles.
 * @param {HTMLFormElement} form
 * @param {string} name
 * @param {number | null} cents
 * @returns {void}
 */
function setPriceField(form, name, cents) {
  const field = form.elements.namedItem(name);
  if (field instanceof HTMLInputElement) {
    field.value = cents === null ? "" : String(cents / 100);
  }
}

/* ---------------------------- Sincronización ---------------------------- */

/**
 * Lleva la consulta a los campos. No pisa el campo que tiene el foco.
 * @param {HTMLFormElement} form
 * @param {CatalogQuery} query
 * @returns {void}
 */
function syncFormWithQuery(form, query) {
  for (const element of form.elements) {
    if (!(element instanceof HTMLInputElement) || element === document.activeElement && element.type === "number") {
      continue;
    }

    switch (element.name) {
      case "category":
        element.checked = element.value === query.category;
        break;
      case "brand":
        element.checked = query.brands.includes(element.value);
        break;
      case "minRating":
        element.checked = Number(element.value) === query.minRating;
        break;
      case "inStock":
      case "onSale":
      case "favoritesOnly":
        element.checked = query[element.name];
        break;
      case "priceMin":
        element.value = query.priceMin === null ? "" : String(query.priceMin / 100);
        break;
      case "priceMax":
        element.value = query.priceMax === null ? "" : String(query.priceMax / 100);
        break;
      default:
        break;
    }
  }
}

/**
 * Actualiza los contadores y atenúa las opciones que darían cero resultados.
 * @param {HTMLFormElement} form
 * @param {CatalogResult} result
 * @returns {void}
 */
function syncCounts(form, result) {
  for (const counter of form.querySelectorAll("[data-count-for]")) {
    if (!(counter instanceof HTMLElement)) {
      continue;
    }
    const [name, value] = (counter.dataset.countFor ?? "").split(":");
    const counts = name === "category" ? result.categoryCounts : result.brandCounts;
    const count = counts.get(value) ?? 0;

    counter.textContent = String(count);
    counter.closest(".filter-option")?.toggleAttribute("data-empty", count === 0);
  }
}

/* ---------------------------- Inicio ---------------------------- */

/**
 * @param {AppContext} ctx
 * @returns {void}
 */
export function initFiltersPanel(ctx) {
  const panel = requireElement("[data-filters-panel]", HTMLElement);
  const form = requireElement("[data-filters-form]", HTMLFormElement);
  const openButton = findElement("[data-filters-open]", HTMLButtonElement);
  const activeCount = findElement("[data-filters-active-count]", HTMLElement);

  const applyPrice = debounce(() => {
    ctx.actions.setPriceRange(readPriceField(form, "priceMin"), readPriceField(form, "priceMax"));
  }, 450);

  /**
   * El deslizador escribe en las casillas «Desde» y «Hasta» (que siguen siendo
   * la fuente del filtro) y aplica con el mismo retardo que al escribir.
   * @param {number | null} min
   * @param {number | null} max
   */
  function onSlide(min, max) {
    setPriceField(form, "priceMin", min);
    setPriceField(form, "priceMax", max);
    applyPrice();
  }

  const { elements, slider } = buildFormContent(ctx, onSlide);
  form.replaceChildren(...elements);
  const applyButton = requireElement("[data-filters-close]", HTMLButtonElement, form);

  /* ---- Formulario → acciones ---- */

  form.addEventListener("change", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) {
      return;
    }

    switch (target.name) {
      case "category":
        ctx.actions.setCategory(target.value);
        break;
      case "brand":
        ctx.actions.toggleBrand(target.value);
        break;
      case "minRating":
        ctx.actions.setMinRating(Number(target.value));
        break;
      case "inStock":
      case "onSale":
      case "favoritesOnly":
        ctx.actions.setFlag(target.name, target.checked);
        break;
      case "priceMin":
      case "priceMax":
        applyPrice.cancel();
        ctx.actions.setPriceRange(readPriceField(form, "priceMin"), readPriceField(form, "priceMax"));
        break;
      default:
        break;
    }
  });

  // Los precios se aplican también mientras se escribe, con retardo; el deslizador sigue a las casillas.
  form.addEventListener("input", (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.type === "number") {
      slider.setValue(readPriceField(form, "priceMin"), readPriceField(form, "priceMax"));
      applyPrice();
    }
  });

  form.addEventListener("submit", (event) => event.preventDefault());

  for (const resetButton of document.querySelectorAll("[data-filters-reset]")) {
    resetButton.addEventListener("click", () => {
      applyPrice.cancel();
      ctx.actions.resetFilters();
    });
  }

  /* ---- Hoja móvil ---- */

  /** @param {boolean} open */
  function setSheetOpen(open) {
    panel.dataset.open = String(open);
    openButton?.setAttribute("aria-expanded", String(open));
    if (open) {
      form.querySelector("input")?.focus();
    } else {
      openButton?.focus();
    }
  }

  openButton?.addEventListener("click", () => setSheetOpen(panel.dataset.open !== "true"));
  applyButton.addEventListener("click", () => setSheetOpen(false));
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && panel.dataset.open === "true") {
      setSheetOpen(false);
    }
  });

  /* ---- Estado → formulario ---- */

  ctx.store.select(
    (state) => state.query,
    (query) => {
      syncFormWithQuery(form, query);
      // Mientras se arrastra un tirador no se le mueve desde fuera.
      const dragging = document.activeElement instanceof HTMLInputElement && document.activeElement.type === "range" && form.contains(document.activeElement);
      if (!dragging) {
        slider.setValue(query.priceMin, query.priceMax);
      }
      const active = countActiveFilters(query);
      if (activeCount !== null) {
        activeCount.textContent = active > 0 ? `(${active})` : "";
      }
    },
  );

  ctx.store.select(
    (state) => ctx.selectors.catalogResult(state),
    (result) => {
      syncCounts(form, result);
      applyButton.textContent = `Ver ${pluralize(result.total, "producto", "productos")}`;
    },
  );
}
