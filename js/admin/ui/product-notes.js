// @ts-check

/**
 * @file Avisos del producto abierto.
 * Responsabilidad única: mostrar, al principio del formulario, lo que conviene
 * revisar del producto que se está editando (js/admin/review/catalog-review.js)
 * y ofrecer el arreglo cuando es cosa de un clic.
 *
 * El formulario (product-form.js) solo deja el hueco, marcado con
 * data-product-notes="<id del producto>"; este módulo lo rellena y lo mantiene
 * al día mientras se escribe.
 */

import { el, replaceChildren } from "../../lib/dom.js";
import { debounce } from "../../lib/debounce.js";
import { movedToCategory } from "../bulk/selection-ops.js";
import { notesOfProduct } from "../review/catalog-review.js";

/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../../ui/toast.js").Toaster} Toaster */
/** @typedef {import("./review-dialog.js").CatalogReview} CatalogReview */
/** @typedef {import("../review/catalog-review.js").ReviewNote} ReviewNote */

/** Espera tras la última tecla antes de volver a revisar: los avisos no deben parpadear mientras se escribe. */
const REFRESH_DELAY_MS = 300;

/**
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @param {CatalogReview} review
 * @returns {void}
 */
export function initProductNotes(admin, toast, review) {
  /**
   * Pasa el producto a la categoría sugerida, con la opción de deshacerlo.
   * @param {string} productId
   * @param {string} categoryId
   * @returns {void}
   */
  function moveTo(productId, categoryId) {
    const state = admin.store.getState();
    const category = state.categories.find((item) => item.id === categoryId);
    if (category === undefined) {
      return;
    }
    const previous = admin.replaceProducts(movedToCategory(state.products, new Set([productId]), categoryId));
    toast.show(`Ahora está en «${category.name}». Publica para aplicarlo en la tienda.`, {
      tone: "success",
      durationMs: 9000,
      action: { label: "Deshacer", onClick: () => admin.replaceProducts(previous) },
    });
  }

  /**
   * Un aviso, con su arreglo si lo tiene.
   * @param {ReviewNote} note
   * @returns {HTMLElement}
   */
  function noteItem(note) {
    const productId = note.productId;
    const suggested = note.suggestedCategory;
    const category = suggested === undefined ? undefined : admin.store.getState().categories.find((item) => item.id === suggested);
    if (productId === null || suggested === undefined || category === undefined) {
      // Aquí, con el producto delante, sí cabe decir cómo se arregla.
      return el("li", { text: note.hint === undefined ? note.message : `${note.message} ${note.hint}` });
    }
    return el("li", {}, [
      `${note.message} `,
      el("button", {
        className: "link-button",
        text: `Pasarlo a «${category.name}»`,
        attrs: { type: "button" },
        on: { click: () => moveTo(productId, suggested) },
      }),
    ]);
  }

  /** Rellena el hueco del formulario abierto, si lo hay. */
  function render() {
    const slot = document.querySelector("[data-product-notes]");
    if (!(slot instanceof HTMLElement)) {
      return;
    }
    const notes = notesOfProduct(review.notes(), slot.dataset.productNotes ?? "");
    slot.hidden = notes.length === 0;
    if (notes.length === 0) {
      replaceChildren(slot, []);
      return;
    }
    replaceChildren(slot, [
      el("p", { className: "product-notes__title", text: "Conviene revisar" }),
      el("ul", { className: "product-notes__list" }, notes.map(noteItem)),
    ]);
  }

  const refresh = debounce(render, REFRESH_DELAY_MS);

  // Al abrir otro producto se pinta en el acto; mientras se escribe, tras una pausa.
  admin.store.select((state) => ({ id: state.selectedId, revision: state.revision }), () => {
    refresh.cancel();
    render();
  }, { shallow: true });
  admin.store.subscribe(() => refresh());
}
