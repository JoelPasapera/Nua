// @ts-check

/**
 * @file Selección múltiple en la lista del panel.
 * Responsabilidad única: el modo «seleccionar varios»: llevar la cuenta de los
 * productos marcados y aplicarles un cambio en bloque (moverlos de categoría,
 * agotarlos o eliminarlos), siempre con la opción de deshacer.
 *
 * Qué lista queda tras cada cambio lo calcula js/admin/bulk/selection-ops.js;
 * la lista de productos (product-list.js) dibuja las casillas y avisa aquí de
 * cada clic.
 */

import { el, requireElement } from "../../lib/dom.js";
import { sampleProductIds } from "../../domain/sample-catalog.js";
import { allHidden, changedCount, idsBetween, movedToCategory, soldOut, withVisibility, withoutProducts } from "../bulk/selection-ops.js";
import { categoryOptions } from "./category-options.js";
import { confirmAction } from "./confirm-dialog.js";

/** @typedef {import("../../types.js").Product} Product */
/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../../ui/toast.js").Toaster} Toaster */

/**
 * Lo que la selección necesita de la lista de productos.
 * @typedef {Object} ListView
 * @property {() => readonly string[]} visibleIds  Ids de los productos a la vista (con el filtro de búsqueda), en orden.
 * @property {() => void} redraw                   Vuelve a dibujar la lista (cambió el modo).
 * @property {() => void} syncPicks                Pone cada casilla como diga la selección, sin redibujar.
 */

/**
 * Lo que la lista de productos necesita de la selección.
 * @typedef {Object} ListSelection
 * @property {() => boolean} isActive                           ¿Está activo el modo «seleccionar varios»?
 * @property {(id: string) => boolean} has                      ¿Está marcado ese producto?
 * @property {(id: string, extendRange: boolean) => void} pick  Clic en un producto; con `extendRange`, marca el tramo desde el anterior.
 * @property {() => void} refresh                               La lista visible cambió (búsqueda): actualiza los textos.
 * @property {() => void} startWithSamples                      Entra en el modo con los productos de ejemplo ya marcados.
 */

/** Recordatorio de que nada cambia en la tienda hasta publicar. */
const PUBLISH_NOTE = "Publica para aplicarlo en la tienda.";

/**
 * "1 producto" / "3 productos".
 * @param {number} count
 * @returns {string}
 */
function productsText(count) {
  return count === 1 ? "1 producto" : `${count} productos`;
}

/**
 * Pregunta a qué categoría mover los productos marcados.
 * @param {AdminStore} admin
 * @param {number} count  Productos marcados.
 * @returns {Promise<string | null>}  Id de la categoría, o null si se canceló.
 */
function askCategory(admin, count) {
  return new Promise((resolve) => {
    const select = el("select", { className: "select", attrs: { id: "move-category" } }, categoryOptions(admin.store.getState().categories, ""));
    const dialog = el("dialog", { className: "dialog admin-confirm", attrs: { "aria-labelledby": "move-title" } }, [
      el("form", { className: "admin-confirm__body", attrs: { method: "dialog" } }, [
        el("h2", { className: "admin-confirm__title", text: `Mover ${productsText(count)}`, attrs: { id: "move-title" } }),
        el("div", { className: "field" }, [
          el("label", { className: "field__label", text: "Categoría de destino", attrs: { for: "move-category" } }),
          select,
        ]),
        el("div", { className: "admin-confirm__actions" }, [
          el("button", { className: "button button--ghost", text: "Cancelar", attrs: { value: "cancel", type: "submit" } }),
          el("button", { className: "button", text: "Mover aquí", attrs: { value: "ok", type: "submit" } }),
        ]),
      ]),
    ]);
    dialog.addEventListener("close", () => {
      resolve(dialog.returnValue === "ok" && select.value !== "" ? select.value : null);
      dialog.remove();
    });
    document.body.appendChild(dialog);
    dialog.showModal();
  });
}

/**
 * Pone en marcha la selección múltiple.
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @param {ListView} list
 * @returns {ListSelection}
 */
export function initListSelection(admin, toast, list) {
  const toggle = requireElement("[data-select-toggle]", HTMLButtonElement);
  const bar = requireElement("[data-select-bar]", HTMLElement);
  const count = requireElement("[data-select-count]", HTMLElement);
  const pickVisible = requireElement("[data-select-visible]", HTMLButtonElement);
  const pickSamples = requireElement("[data-select-samples]", HTMLButtonElement);
  const pickNone = requireElement("[data-select-none]", HTMLButtonElement);
  const moveButton = requireElement("[data-select-move]", HTMLButtonElement);
  const soldOutButton = requireElement("[data-select-soldout]", HTMLButtonElement);
  const hideButton = requireElement("[data-select-hide]", HTMLButtonElement);
  const removeButton = requireElement("[data-select-remove]", HTMLButtonElement);

  let active = false;
  /** Ids de los productos marcados. */
  /** @type {Set<string>} */
  let picked = new Set();
  /** Último producto en el que se hizo clic: de ahí parte el tramo de Mayús + clic. */
  /** @type {string | null} */
  let anchorId = null;

  /** @returns {Product[]} */
  const products = () => admin.store.getState().products;

  /**
   * Pone al día los textos y botones de la barra.
   * @returns {void}
   */
  function renderBar() {
    toggle.textContent = active ? "Listo" : "Seleccionar varios";
    toggle.setAttribute("aria-pressed", String(active));
    bar.hidden = !active;
    if (!active) {
      return;
    }

    count.textContent = picked.size === 0
      ? "Marca en la lista los productos que quieras cambiar."
      : `${picked.size === 1 ? "1 seleccionado" : `${picked.size} seleccionados`}`;

    const visible = list.visibleIds().length;
    pickVisible.textContent = `Todos los de la lista (${visible})`;
    pickVisible.disabled = visible === 0;

    const samples = sampleProductIds(products()).length;
    pickSamples.hidden = samples === 0;
    pickSamples.textContent = `Los de ejemplo (${samples})`;
    pickNone.disabled = picked.size === 0;

    for (const button of [moveButton, soldOutButton, hideButton, removeButton]) {
      button.disabled = picked.size === 0;
    }
    // El mismo botón oculta o vuelve a mostrar, según lo que haya marcado.
    hideButton.textContent = allHidden(products(), picked) ? "Mostrar" : "Ocultar";
  }

  /**
   * Cambia qué productos están marcados.
   * @param {Iterable<string>} ids
   * @returns {void}
   */
  function setPicked(ids) {
    picked = new Set(ids);
    renderBar();
    list.syncPicks();
  }

  /**
   * Entra o sale del modo. Al salir no queda nada marcado.
   * @param {boolean} next
   * @returns {void}
   */
  function setActive(next) {
    active = next;
    picked = new Set();
    anchorId = null;
    renderBar();
    list.redraw();
  }

  /**
   * Aplica un cambio en bloque y ofrece deshacerlo.
   * @param {Product[]} next       La lista de productos que queda.
   * @param {string} message       Qué se hizo ("3 productos agotados.").
   * @returns {void}
   */
  function apply(next, message) {
    const previous = admin.replaceProducts(next);
    toast.show(`${message} ${PUBLISH_NOTE}`, {
      tone: "success",
      durationMs: 9000,
      action: { label: "Deshacer", onClick: () => admin.replaceProducts(previous) },
    });
  }

  toggle.addEventListener("click", () => setActive(!active));
  pickVisible.addEventListener("click", () => setPicked([...picked, ...list.visibleIds()]));
  pickSamples.addEventListener("click", () => setPicked([...picked, ...sampleProductIds(products())]));
  pickNone.addEventListener("click", () => setPicked([]));

  moveButton.addEventListener("click", async () => {
    const categoryId = await askCategory(admin, picked.size);
    if (categoryId === null) {
      return;
    }
    const before = products();
    const after = movedToCategory(before, picked, categoryId);
    const moved = changedCount(before, after);
    const category = admin.store.getState().categories.find((item) => item.id === categoryId);
    const name = category === undefined ? categoryId : category.name;
    if (moved === 0) {
      toast.show(`Ya estaban en «${name}».`);
      return;
    }
    apply(after, `${productsText(moved)} ${moved === 1 ? "movido" : "movidos"} a «${name}».`);
  });

  soldOutButton.addEventListener("click", () => {
    const before = products();
    const after = soldOut(before, picked);
    const changed = changedCount(before, after);
    if (changed === 0) {
      toast.show("Ya estaban agotados.");
      return;
    }
    apply(after, `${productsText(changed)} ${changed === 1 ? "agotado" : "agotados"}.`);
  });

  hideButton.addEventListener("click", () => {
    const before = products();
    // Con todos los marcados ya ocultos, el botón los devuelve a la tienda; si no, los oculta.
    const show = allHidden(before, picked);
    const after = withVisibility(before, picked, !show);
    const changed = changedCount(before, after);
    if (changed === 0) {
      return;
    }
    const message = show
      ? `${productsText(changed)} ${changed === 1 ? "vuelve" : "vuelven"} a verse en la tienda.`
      : `${productsText(changed)} ${changed === 1 ? "oculto" : "ocultos"}: ${changed === 1 ? "sigue" : "siguen"} en el catálogo, pero no en la tienda.`;
    apply(after, message);
  });

  removeButton.addEventListener("click", async () => {
    const total = picked.size;
    const ok = await confirmAction({
      title: `Eliminar ${productsText(total)}`,
      message: `${total === 1 ? "Se quitará del catálogo" : "Se quitarán del catálogo"}, con sus fotos. No se aplica en la tienda hasta que publiques, y justo después de eliminar puedes deshacerlo.`,
      confirmLabel: total === 1 ? "Eliminar producto" : `Eliminar ${total} productos`,
      danger: true,
    });
    if (!ok) {
      return;
    }
    const after = withoutProducts(products(), picked);
    apply(after, `${productsText(total)} ${total === 1 ? "eliminado" : "eliminados"}.`);
  });

  // Si el catálogo cambia por otro lado (deshacer, importar), no puede quedar marcado un producto que ya no existe.
  admin.store.select((state) => state.products, (current) => {
    const existing = new Set(current.map((product) => product.id));
    const stillThere = [...picked].filter((id) => existing.has(id));
    if (stillThere.length !== picked.size) {
      picked = new Set(stillThere);
    }
    renderBar();
  }, { immediate: false });

  renderBar();

  return {
    isActive: () => active,
    has: (id) => picked.has(id),
    pick(id, extendRange) {
      const willBePicked = !picked.has(id);
      // Mayús + clic: todo el tramo desde el último clic queda como el producto tocado.
      const ids = extendRange && anchorId !== null ? idsBetween(list.visibleIds(), anchorId, id) : [id];
      const next = new Set(picked);
      for (const each of ids) {
        if (willBePicked) {
          next.add(each);
        } else {
          next.delete(each);
        }
      }
      anchorId = id;
      setPicked(next);
    },
    refresh: renderBar,
    startWithSamples() {
      setActive(true);
      setPicked(sampleProductIds(products()));
      bar.scrollIntoView({ block: "nearest" });
    },
  };
}
