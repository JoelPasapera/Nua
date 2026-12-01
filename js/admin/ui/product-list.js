// @ts-check

/**
 * @file Lista de productos del panel.
 * Responsabilidad única: mostrar todos los productos con su foto, precio y
 * avisos, filtrarlos por texto y seleccionar el que se edita. En el modo
 * «seleccionar varios» (list-selection.js) cada producto lleva una casilla.
 */

import { el, requireElement, replaceChildren } from "../../lib/dom.js";
import { formatMoney, pluralize } from "../../lib/format.js";
import { normalizeText } from "../../lib/text.js";
import { watchPhotoBackdrop } from "../../ui/components/photo-backdrop.js";
import { displayUrl, thumbOf } from "../image-store.js";
import { validateCatalog } from "../catalog-serializer.js";
import { confirmAction } from "./confirm-dialog.js";
import { initListSelection } from "./list-selection.js";

/** @typedef {import("../../types.js").Product} Product */
/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../../ui/toast.js").Toaster} Toaster */

/**
 * Lo que el resto del panel puede pedirle a la lista.
 * @typedef {Object} ProductList
 * @property {() => void} selectSamples  Deja marcados los productos de ejemplo, listos para quitarlos.
 */

/**
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @returns {ProductList}
 */
export function initProductList(admin, toast) {
  const list = requireElement("[data-product-list]", HTMLUListElement);
  const search = requireElement("[data-list-search]", HTMLInputElement);
  const count = requireElement("[data-list-count]", HTMLElement);
  const addButton = requireElement("[data-add-product]", HTMLButtonElement);
  const clearRatings = requireElement("[data-clear-ratings]", HTMLButtonElement);
  const removeAll = requireElement("[data-remove-all]", HTMLButtonElement);

  /** Ids de los productos a la vista, en orden (cambia con la búsqueda). */
  /** @type {string[]} */
  let visibleIds = [];

  const selection = initListSelection(admin, toast, {
    visibleIds: () => visibleIds,
    redraw: () => render(),
    syncPicks: () => {
      for (const box of list.querySelectorAll("input.admin-item__check")) {
        const item = box.closest("[data-product-id]");
        if (box instanceof HTMLInputElement && item instanceof HTMLElement) {
          box.checked = selection.has(item.dataset.productId ?? "");
        }
      }
    },
  });

  /**
   * @param {Product} product
   * @param {boolean} selected
   * @param {boolean} hasIssues
   * @returns {HTMLLIElement}
   */
  function createItem(product, selected, hasIssues) {
    const image = product.images[0];
    const media = image === undefined
      ? el("span", { className: "admin-item__noimg", text: "Sin foto" })
      : el("img", { className: "admin-item__img", attrs: { src: displayUrl(thumbOf(image)), alt: "", width: 56, height: 56, loading: "lazy" } });
    if (media instanceof HTMLImageElement) {
      // Una foto con fondo propio llena su cuadro, como en la tienda (admin.css).
      watchPhotoBackdrop(media);
    }

    /** @type {string[]} */
    const notes = [];
    if (product.stock <= 0) {
      notes.push("Agotado");
    }
    if (product.compareAt !== undefined) {
      notes.push("Oferta");
    }

    const name = product.name.trim() === "" ? "Producto nuevo" : product.name;
    const content = [
      media,
      el("span", { className: "admin-item__text" }, [
        el("span", { className: "admin-item__name", text: name }),
        el("span", { className: "admin-item__meta mono", text: [product.price > 0 ? formatMoney(product.price) : "Sin precio", ...notes].join(" · ") }),
      ]),
      hasIssues ? el("span", { className: "admin-item__warn", text: "!", attrs: { title: "Le falta información", "aria-label": "Le falta información" } }) : null,
    ];

    // Seleccionando varios, la fila es la etiqueta de su casilla: un clic en cualquier parte la marca.
    if (selection.isActive()) {
      return el("li", {}, [
        el("label", { className: "admin-item admin-item--pick", dataset: { productId: product.id } }, [
          el("input", { className: "admin-item__check", attrs: { type: "checkbox", checked: selection.has(product.id), "aria-label": `Seleccionar ${name}` } }),
          ...content,
        ]),
      ]);
    }

    return el("li", {}, [
      el("button", {
        className: "admin-item",
        attrs: { type: "button", "aria-current": selected ? "true" : false },
        dataset: { productId: product.id },
      }, content),
    ]);
  }

  function render() {
    const state = admin.store.getState();
    const query = normalizeText(search.value.trim());
    const withIssues = new Set(validateCatalog(state.products, state.categories).map((issue) => issue.productId));

    const visible = query === ""
      ? state.products
      : state.products.filter((product) => normalizeText(`${product.name} ${product.brand} ${product.id}`).includes(query));

    visibleIds = visible.map((product) => product.id);
    replaceChildren(list, visible.map((product) => createItem(product, product.id === state.selectedId, withIssues.has(product.id))));
    count.textContent = query === ""
      ? pluralize(state.products.length, "producto", "productos")
      : `${visible.length} de ${state.products.length}`;
    selection.refresh();
  }

  list.addEventListener("click", (event) => {
    const target = event.target;
    const item = target instanceof Element ? target.closest("[data-product-id]") : null;
    if (!(item instanceof HTMLElement)) {
      return;
    }
    const id = item.dataset.productId ?? "";
    if (!selection.isActive()) {
      admin.select(id);
      return;
    }
    // La fila es la etiqueta de su casilla, y el navegador trasladaría a la casilla
    // un segundo clic (no siempre: con Mayús, Chrome lo toma por una selección de
    // texto y no lo traslada). Se anula ese traslado y se marca aquí, una sola vez.
    if (!(target instanceof HTMLInputElement)) {
      event.preventDefault();
    }
    selection.pick(id, event.shiftKey);
  });

  search.addEventListener("input", render);
  addButton.addEventListener("click", () => {
    search.value = "";
    admin.addProduct();
    document.getElementById("f-name")?.focus();
  });

  clearRatings.addEventListener("click", async () => {
    const ok = await confirmAction({
      title: "Quitar valoraciones de ejemplo",
      message: "Las estrellas y reseñas del catálogo de ejemplo no son de clientes reales. Se pondrán en cero en todos los productos; la tienda no muestra estrellas hasta que haya reseñas.",
      confirmLabel: "Quitar valoraciones",
    });
    if (ok) {
      admin.clearRatings();
      toast.show("Valoraciones en cero. Guarda para aplicarlo a la tienda.", { tone: "success" });
    }
  });

  removeAll.addEventListener("click", async () => {
    const total = admin.store.getState().products.length;
    const ok = await confirmAction({
      title: "Vaciar el catálogo",
      message: `Se quitarán los ${total} productos para empezar con los tuyos. No se aplica hasta que guardes; si te arrepientes, recarga la página sin guardar.`,
      confirmLabel: "Vaciar catálogo",
      danger: true,
    });
    if (ok) {
      admin.removeAll();
    }
  });

  admin.store.select((state) => ({ products: state.products, selectedId: state.selectedId }), render, { shallow: true });

  return {
    selectSamples() {
      // Con una búsqueda escrita, parte de los marcados quedaría fuera de la vista.
      search.value = "";
      selection.startWithSamples();
    },
  };
}
