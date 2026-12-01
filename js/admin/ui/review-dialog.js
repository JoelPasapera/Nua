// @ts-check

/**
 * @file Revisión antes de publicar.
 * Responsabilidad única: mostrar los avisos de la revisión del catálogo
 * (js/admin/review/catalog-review.js) en dos momentos: cuando se pide, desde
 * el enlace «N cosas por revisar» de la lista, y justo antes de guardar, si hay
 * avisos que todavía no se habían visto. Ningún aviso impide publicar.
 */

import { debounce } from "../../lib/debounce.js";
import { el, requireElement, replaceChildren } from "../../lib/dom.js";
import { groupNotes, reviewCatalog, unseenNotes } from "../review/catalog-review.js";
import { readSeenNotes, rememberNotes } from "../review/review-memory.js";

/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../review/catalog-review.js").ReviewNote} ReviewNote */
/** @typedef {import("../review/catalog-review.js").ReviewGroup} ReviewGroup */

/**
 * Lo que la revisión puede pedirle al resto del panel.
 * @typedef {Object} ReviewActions
 * @property {() => void} selectSamples      Deja marcados en la lista los productos de ejemplo.
 * @property {() => void} openStoreSettings  Abre «Datos de la tienda».
 */

/**
 * @typedef {Object} CatalogReview
 * @property {() => ReviewNote[]} notes  Avisos del catálogo tal como está ahora.
 * @property {(action: string) => Promise<boolean>} confirmBeforeSaving
 *   Antes de guardar: si hay avisos sin ver, los muestra y pregunta. `action` es
 *   el verbo del botón ("Publicar", "Guardar"). Resuelve true si se sigue adelante.
 */

/** Productos que se listan por grupo; el resto se resume. */
const MAX_LISTED = 6;

/** Espera tras el último cambio antes de volver a contar los avisos (se escribe en el formulario tecla a tecla). */
const RECOUNT_DELAY_MS = 250;

/**
 * "1 cosa por revisar" / "7 cosas por revisar".
 * @param {number} count
 * @returns {string}
 */
function pendingText(count) {
  return count === 1 ? "1 cosa por revisar" : `${count} cosas por revisar`;
}

/**
 * Lo que eligió la persona en el diálogo.
 * @typedef {{ type: "proceed" } | { type: "close" } | { type: "product", id: string } | { type: "samples" } | { type: "store-data" }} ReviewChoice
 */

/**
 * Bloque de un grupo de avisos.
 * @param {ReviewGroup} group
 * @returns {HTMLElement}
 */
function groupSection(group) {
  const general = group.notes.filter((note) => note.productId === null);
  const ofProducts = group.notes.filter((note) => note.productId !== null);
  const listed = ofProducts.slice(0, MAX_LISTED);
  const rest = ofProducts.length - listed.length;

  /** @type {(HTMLElement | null)[]} */
  const children = [
    el("h3", { className: "review__title", text: ofProducts.length > 1 ? `${group.title} (${ofProducts.length})` : group.title }),
    el("p", { className: "review__why", text: group.why }),
    ...general.map((note) => el("p", { className: "review__general", text: note.message })),
  ];

  if (group.kind === "samples") {
    children.push(el("button", { className: "button button--ghost button--small", text: "Seleccionarlos en la lista", attrs: { type: "submit", value: "samples" } }));
  }
  if (group.kind === "store-data") {
    children.push(el("button", { className: "button button--ghost button--small", text: "Completar los datos", attrs: { type: "submit", value: "store-data" } }));
  }
  if (listed.length > 0) {
    children.push(el("ul", { className: "issues" }, listed.map((note) =>
      el("li", {}, [
        el("button", { className: "issues__link", attrs: { type: "submit", value: `product:${note.productId}` } }, [
          el("strong", { text: note.productName }),
          `: ${note.message}`,
        ]),
      ]),
    )));
  }
  if (rest > 0) {
    children.push(el("p", { className: "review__rest", text: rest === 1 ? "Y 1 producto más." : `Y ${rest} productos más.` }));
  }
  return el("section", { className: "review__group", dataset: { reviewKind: group.kind } }, children);
}

/**
 * Muestra los avisos y espera a que se elija qué hacer.
 * @param {Object} options
 * @param {string} options.title
 * @param {string} options.intro
 * @param {readonly ReviewNote[]} options.notes
 * @param {string | null} options.footnote       Línea final (p. ej. los avisos ya vistos), o null.
 * @param {string | null} options.proceedLabel   Texto del botón que sigue adelante; null si solo se consulta.
 * @returns {Promise<ReviewChoice>}
 */
function showReview({ title, intro, notes, footnote, proceedLabel }) {
  return new Promise((resolve) => {
    const actions = proceedLabel === null
      ? [el("button", { className: "button", text: "Cerrar", attrs: { type: "submit", value: "close" } })]
      : [
        el("button", { className: "button button--ghost", text: "Revisar ahora", attrs: { type: "submit", value: "close" } }),
        el("button", { className: "button", text: proceedLabel, attrs: { type: "submit", value: "proceed" } }),
      ];

    const dialog = el("dialog", { className: "dialog admin-confirm admin-confirm--wide review", attrs: { "aria-labelledby": "review-title" } }, [
      el("form", { className: "admin-confirm__body", attrs: { method: "dialog" } }, [
        el("h2", { className: "admin-confirm__title", text: title, attrs: { id: "review-title" } }),
        el("p", { className: "review__intro", text: intro }),
        el("div", { className: "review__groups" }, groupNotes(notes).map(groupSection)),
        footnote === null ? null : el("p", { className: "review__rest", text: footnote }),
        el("div", { className: "admin-confirm__actions" }, actions),
      ]),
    ]);

    dialog.addEventListener("close", () => {
      const value = dialog.returnValue;
      dialog.remove();
      if (value === "proceed") {
        resolve({ type: "proceed" });
      } else if (value === "samples") {
        resolve({ type: "samples" });
      } else if (value === "store-data") {
        resolve({ type: "store-data" });
      } else if (value.startsWith("product:")) {
        resolve({ type: "product", id: value.slice("product:".length) });
      } else {
        // «Revisar ahora», «Cerrar» o la tecla Esc.
        resolve({ type: "close" });
      }
    });
    document.body.appendChild(dialog);
    dialog.showModal();
  });
}

/**
 * Pone en marcha la revisión.
 * @param {AdminStore} admin
 * @param {ReviewActions} actions
 * @returns {CatalogReview}
 */
export function initCatalogReview(admin, actions) {
  const opener = requireElement("[data-review-open]", HTMLButtonElement);

  /** @returns {ReviewNote[]} */
  function notes() {
    const state = admin.store.getState();
    return reviewCatalog(state.products, state.categories, state.settings);
  }

  /**
   * Hace lo que se eligió en el diálogo, salvo seguir adelante.
   * @param {ReviewChoice} choice
   * @param {readonly ReviewNote[]} shown  Los avisos que se mostraron.
   * @returns {void}
   */
  function follow(choice, shown) {
    if (choice.type === "product") {
      admin.select(choice.id);
    } else if (choice.type === "samples") {
      actions.selectSamples();
    } else if (choice.type === "store-data") {
      actions.openStoreSettings();
    } else if (choice.type === "close") {
      // «Revisar ahora» lleva al primer producto con algo pendiente.
      const first = shown.find((note) => note.productId !== null);
      if (first !== undefined && first.productId !== null) {
        admin.select(first.productId);
      }
    }
  }

  /** Pone al día el enlace de la lista. */
  function renderOpener() {
    const count = notes().length;
    opener.hidden = count === 0;
    replaceChildren(opener, [pendingText(count)]);
  }

  admin.store.subscribe(debounce(renderOpener, RECOUNT_DELAY_MS));
  renderOpener();

  opener.addEventListener("click", async () => {
    const current = notes();
    const choice = await showReview({
      title: pendingText(current.length).replace(/^./, (first) => first.toUpperCase()),
      intro: "Nada de esto impide publicar. Son detalles para que la tienda se vea completa y tus productos se encuentren.",
      notes: current,
      footnote: null,
      proceedLabel: null,
    });
    // Al consultar, «Cerrar» solo cierra: no lleva a ningún producto.
    if (choice.type !== "close") {
      follow(choice, current);
    }
  });

  return {
    notes,
    async confirmBeforeSaving(action) {
      const current = notes();
      const fresh = unseenNotes(current, readSeenNotes());
      if (fresh.length === 0) {
        return true;
      }
      const alreadySeen = current.length - fresh.length;
      const choice = await showReview({
        title: `Antes de ${action.toLowerCase()}, revisa esto`,
        intro: "Nada de esto impide seguir. Son detalles para que la tienda se vea completa y tus productos se encuentren.",
        notes: fresh,
        footnote: alreadySeen === 0 ? null : `Además ${alreadySeen === 1 ? "queda 1 aviso que ya habías visto" : `quedan ${alreadySeen} avisos que ya habías visto`}: están en «${pendingText(current.length)}», sobre la lista.`,
        proceedLabel: `${action} de todos modos`,
      });
      if (choice.type === "proceed") {
        // Ya se vieron: la próxima vez solo interrumpen los avisos nuevos.
        rememberNotes(current.map((note) => note.signature));
        return true;
      }
      follow(choice, fresh);
      return false;
    },
  };
}
