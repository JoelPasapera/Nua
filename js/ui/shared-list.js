// @ts-check

/**
 * @file Lista compartida: lo que trae un enlace #/lista/….
 * Responsabilidad única: cuando la tienda se abre con un enlace de lista,
 * enseñar qué trae (a precios de hoy) y dejar que quien lo abrió decida:
 * usarla, sumarla a la que ya tenía o dejarla pasar.
 *
 * Nunca cambia «Mi lista» sin preguntar: un enlace lo puede mandar cualquiera,
 * y quien lo abre puede tener ya una lista a medias. Qué se puede llevar hoy de
 * ese enlace lo decide js/domain/list-link.js.
 */

import { countItems, resolveCart } from "../domain/cart.js";
import { sharedListNotes, sharedListOffer } from "../domain/list-link.js";
import { summarizeList } from "../domain/order-list.js";
import { alreadyInList } from "../domain/reorder.js";
import { el } from "../lib/dom.js";
import { formatMoney, pluralize } from "../lib/format.js";
import { closeDialog, openDialog, wireDialogDismiss } from "./components/dialog.js";
import { createProductImage } from "./components/product-image.js";

/** @typedef {import("../state/context.js").AppContext} AppContext */
/** @typedef {import("../types.js").CartLine} CartLine */
/** @typedef {import("../types.js").ResolvedCartLine} ResolvedCartLine */
/** @typedef {import("../domain/list-link.js").SharedListOffer} SharedListOffer */

/** Qué hacer con la lista compartida: sumarla a la que hay o ponerla en su lugar. */
/** @typedef {"add" | "replace"} UseMode */

/** Tiempo de los avisos que traen «Deshacer»: hay que alcanzar a leerlos. */
const UNDO_TOAST_MS = 8000;

/**
 * Una línea de la lista compartida: foto, nombre, cantidad y lo que suma.
 * @param {ResolvedCartLine} line
 * @returns {HTMLLIElement}
 */
function createLine(line) {
  const { product, variant } = line;
  const hasVariants = product.variants.length > 1;

  return el("li", { className: "shared-list__line" }, [
    el("span", { className: "shared-list__media", dataset: { photoFrame: "" } }, [
      createProductImage(variant.thumbnail ?? product.thumbnail, { size: 120 }),
    ]),
    el("span", { className: "shared-list__info" }, [
      el("span", { className: "shared-list__name", text: product.name }),
      hasVariants ? el("span", { className: "shared-list__variant", text: `${product.variantName}: ${variant.label}` }) : null,
      el("span", { className: "shared-list__qty mono", text: `${line.qty} × ${formatMoney(line.unitPrice)}` }),
    ]),
    el("span", { className: "shared-list__total mono", text: formatMoney(line.lineTotal) }),
  ]);
}

/**
 * Cuántos productos distintos hay en unas líneas (dos aromas del mismo jabón son un producto).
 * @param {readonly ResolvedCartLine[]} lines
 * @returns {number}
 */
function countProducts(lines) {
  return new Set(lines.map((line) => line.product.id)).size;
}

/**
 * @param {AppContext} ctx
 * @param {() => void} openCart  Abre «Mi lista», para revisar y enviar lo que se acaba de cargar.
 * @returns {void}
 */
export function initSharedList(ctx, openCart) {
  /** El aviso abierto, si lo hay. */
  /** @type {HTMLDialogElement | null} */
  let current = null;

  /**
   * Pone la lista compartida en «Mi lista» y lo cuenta, con «Deshacer».
   * @param {SharedListOffer} offer
   * @param {UseMode} mode
   * @returns {void}
   */
  function use(offer, mode) {
    const previous = ctx.store.getState().cart;

    if (mode === "replace") {
      ctx.actions.replaceCart(offer.lines);
    } else {
      ctx.actions.addLines(offer.lines);
    }

    const added = countItems(ctx.store.getState().cart) - countItems(previous);
    let message = "Cargamos la lista. Revisa las cantidades y envía tu pedido.";
    if (mode === "add" && previous.length > 0) {
      // Si de algún producto ya se tenía el máximo, no entraron todas: se dice cuántas sí.
      message = added < offer.units
        ? `Sumamos ${pluralize(added, "unidad", "unidades")} a tu lista: del resto ya tenías lo máximo disponible.`
        : "Sumamos la lista a la tuya. Revisa las cantidades y envía tu pedido.";
    }

    openCart();
    ctx.toast.show(message, {
      tone: "success",
      durationMs: UNDO_TOAST_MS,
      action: { label: "Deshacer", onClick: () => ctx.actions.replaceCart(previous) },
    });
  }

  /**
   * @param {SharedListOffer} offer
   * @returns {HTMLDialogElement}
   */
  function createDialog(offer) {
    const lines = resolveCart(offer.lines, ctx.repository);
    const summary = summarizeList(lines);
    const notes = sharedListNotes(offer);
    const hasOwnList = ctx.store.getState().cart.length > 0;

    /**
     * @param {string} label
     * @param {UseMode} mode
     * @param {boolean} primary
     * @returns {HTMLButtonElement}
     */
    const useButton = (label, mode, primary) => el("button", {
      className: primary ? "button button--large" : "button button--ghost button--large",
      text: label,
      // El foco empieza en la acción principal: con Enter se acepta, con Escape se deja pasar.
      attrs: { type: "button", autofocus: primary },
      dataset: { sharedListUse: mode },
      on: {
        click: () => {
          closeDialog(dialog);
          use(offer, mode);
        },
      },
    });

    const actions = hasOwnList
      ? [useButton("Sumar a mi lista", "add", true), useButton("Reemplazar mi lista", "replace", false)]
      : [useButton("Usar esta lista", "replace", true)];

    const dialog = el("dialog", { className: "dialog shared-list", attrs: { "aria-labelledby": "shared-list-title" }, dataset: { sharedList: "" } }, [
      el("div", { className: "shared-list__body" }, [
        el("header", { className: "shared-list__head" }, [
          el("h2", { className: "shared-list__title", text: "Lista compartida", attrs: { id: "shared-list-title" } }),
          el("button", { className: "icon-button", text: "×", attrs: { type: "button", "aria-label": "Cerrar" }, dataset: { dialogClose: "" } }),
        ]),
        el("p", {
          className: "shared-list__lead",
          text: `Este enlace trae ${pluralize(countProducts(lines), "producto", "productos")} (${pluralize(summary.itemCount, "unidad", "unidades")}), a precios de hoy.`,
        }),
        // Con muchos productos, la lista se desplaza dentro de su recuadro: los botones quedan siempre a la vista.
        el("div", { className: "shared-list__scroll", attrs: { tabindex: 0, role: "group", "aria-label": "Productos de la lista compartida" } }, [
          el("ul", { className: "shared-list__lines" }, lines.map(createLine)),
        ]),
        el("dl", { className: "summary" }, [
          el("dt", { className: "summary__total", text: "Total de esta lista" }),
          el("dd", { className: "mono summary__total", text: formatMoney(summary.total) }),
        ]),
        notes.length === 0 ? null : el("ul", { className: "shared-list__notes" }, notes.map((note) => el("li", { text: note }))),
        hasOwnList ? el("p", { className: "shared-list__own", text: "Ya tienes productos en tu lista: puedes sumarle esta o cambiarla por esta." }) : null,
        el("div", { className: "shared-list__actions" }, [
          ...actions,
          el("button", { className: "link-button", text: "Ahora no", attrs: { type: "button" }, dataset: { dialogClose: "" } }),
        ]),
      ]),
    ]);

    wireDialogDismiss(dialog);
    // Cerrado (se use o no), la dirección deja de ser la del enlace: recargar no vuelve a ofrecer la lista.
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (current === dialog) {
        current = null;
      }
      ctx.navigator.closeList();
    });
    return dialog;
  }

  /** Retira el aviso abierto, si lo hay, sin tocar la dirección. */
  function discardCurrent() {
    if (current !== null) {
      current.remove();
      current = null;
    }
  }

  /**
   * @param {string} code  La lista tal como viene en la dirección.
   * @returns {void}
   */
  function present(code) {
    discardCurrent();

    const offer = sharedListOffer(code, ctx.repository, ctx.settings.limits.maxPerLine);
    if (offer === null) {
      ctx.toast.show("No pudimos abrir esa lista: lo que traía ya no está disponible en la tienda.", { tone: "warning", durationMs: UNDO_TOAST_MS });
      ctx.navigator.closeList();
      return;
    }

    // Quien ya la cargó (o abre su propio enlace) no necesita que se la ofrezcan otra vez: sumarla duplicaría las cantidades.
    if (alreadyInList(ctx.store.getState().cart, offer.lines)) {
      ctx.navigator.closeList();
      openCart();
      ctx.toast.show("Tu lista ya tiene todo lo de ese enlace.", { tone: "success" });
      return;
    }

    current = createDialog(offer);
    document.body.appendChild(current);
    openDialog(current);
  }

  ctx.store.select(
    (state) => state.route,
    (route) => {
      if (route.name === "list") {
        present(route.code);
        return;
      }
      // Se salió del enlace por otro camino (botón «Atrás»): el aviso ya no viene a cuento.
      if (current !== null) {
        closeDialog(current);
      }
    },
  );
}
