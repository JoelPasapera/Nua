// @ts-check

/**
 * @file Diálogo «Categorías».
 * Responsabilidad única: mostrar el árbol de categorías y dejar renombrar,
 * crear, ordenar, mover y eliminar (pasando sus productos a otra categoría),
 * sobre una copia que solo se aplica al pulsar «Guardar», con opción de deshacer.
 */

import { el, requireElement } from "../../lib/dom.js";
import { pluralize } from "../../lib/format.js";
import {
  MAX_NAME,
  addCategory,
  canReparent,
  countProducts,
  fromTree,
  moveCategory,
  reassignProducts,
  rekeyNewCategories,
  removeCategory,
  renameCategory,
  reparentCategory,
  toTree,
  validateTree,
} from "../categories/category-ops.js";

/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../../ui/toast.js").Toaster} Toaster */
/** @typedef {import("../categories/category-ops.js").CategoryNode} CategoryNode */
/** @typedef {import("../../types.js").Product} Product */

/**
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @returns {void}
 */
function openCategoriesDialog(admin, toast) {
  const state = admin.store.getState();
  /** Copia de trabajo: árbol y productos (los productos cambian solo al eliminar una categoría). */
  let tree = toTree(state.categories);
  /** @type {Product[]} */
  let products = state.products;
  /** Categoría con la confirmación de borrado abierta. */
  /** @type {string | null} */
  let confirming = null;
  /** Campo que debe recibir el foco tras repintar (una categoría recién creada). */
  /** @type {string | null} */
  let focusId = null;
  /** Ids de las categorías creadas en esta edición (su id se recalcula al guardar). */
  /** @type {Set<string>} */
  const createdIds = new Set();

  const list = el("div", { className: "cat-tree" });
  const issues = el("p", { className: "field__error", attrs: { role: "alert" } });

  /**
   * Productos de una categoría; en un departamento, también los de sus subcategorías.
   * @param {CategoryNode} node
   * @returns {number}
   */
  function productCount(node) {
    const counts = countProducts(products);
    return (counts.get(node.id) ?? 0) + node.children.reduce((sum, child) => sum + (counts.get(child.id) ?? 0), 0);
  }

  /**
   * Botón pequeño de la fila.
   * @param {string} text
   * @param {string} label
   * @param {() => void} onClick
   * @param {boolean} [disabled]
   * @param {string} [extraClass]
   * @returns {HTMLButtonElement}
   */
  function rowButton(text, label, onClick, disabled = false, extraClass = "") {
    return el("button", {
      className: `cat-row__btn ${extraClass}`.trim(),
      text,
      attrs: { type: "button", "aria-label": label, title: label, disabled },
      on: { click: onClick },
    });
  }

  /**
   * Selector «Mover a…» con los destinos posibles de la categoría.
   * @param {CategoryNode} node
   * @param {CategoryNode | null} parent
   * @returns {HTMLSelectElement | null}
   */
  function moveSelect(node, parent) {
    /** @type {HTMLOptionElement[]} */
    const options = [];
    if (parent !== null) {
      options.push(el("option", { text: "Hacerla departamento", attrs: { value: "__root__" } }));
    }
    for (const department of tree) {
      if (canReparent(tree, node.id, department.id)) {
        options.push(el("option", { text: `Dentro de ${department.name.trim() || "(sin nombre)"}`, attrs: { value: department.id } }));
      }
    }
    if (options.length === 0) {
      return null;
    }
    const select = el("select", { className: "input cat-row__move", attrs: { "aria-label": `Mover ${node.name}` } }, [
      el("option", { text: "Mover a…", attrs: { value: "" } }),
      ...options,
    ]);
    select.addEventListener("change", () => {
      if (select.value === "") {
        return;
      }
      tree = reparentCategory(tree, node.id, select.value === "__root__" ? null : select.value);
      render();
    });
    return select;
  }

  /**
   * Confirmación de borrado: si tiene productos, a qué categoría pasarlos.
   * @param {CategoryNode} node
   * @returns {HTMLElement}
   */
  function deleteConfirm(node) {
    const count = productCount(node);
    const removedIds = new Set([node.id, ...node.children.map((child) => child.id)]);
    // Destinos posibles: categorías finales (un departamento con subcategorías no se elige).
    const remaining = fromTree(tree).filter((category) => !removedIds.has(category.id));
    const targets = remaining.filter((category) => !remaining.some((other) => other.parent === category.id));
    const target = el("select", { className: "input", attrs: { "aria-label": "Pasar los productos a" } },
      targets.map((category) => {
        const parent = remaining.find((item) => item.id === category.parent);
        return el("option", { text: parent === undefined ? category.name : `${parent.name} › ${category.name}`, attrs: { value: category.id } });
      }));

    const subcats = node.children.length > 0 ? ` y sus ${pluralize(node.children.length, "subcategoría", "subcategorías")}` : "";
    const confirm = el("button", { className: "button button--danger button--small", text: "Eliminar", attrs: { type: "button" } });
    confirm.addEventListener("click", () => {
      const result = removeCategory(tree, node.id);
      if (count > 0) {
        products = reassignProducts(products, result.removed, target.value);
      }
      tree = result.tree;
      confirming = null;
      render();
    });

    const canDelete = targets.length > 0 || count === 0;
    return el("div", { className: "cat-confirm", attrs: { role: "group", "aria-label": `Eliminar ${node.name}` } }, [
      el("p", {
        text: count === 0
          ? `¿Eliminar «${node.name}»${subcats}? No tiene productos.`
          : `«${node.name}»${subcats} tiene ${pluralize(count, "producto", "productos")}. Pásalos a:`,
      }),
      count > 0 && targets.length > 0 ? target : null,
      count > 0 && targets.length === 0 ? el("p", { className: "field__error", text: "Crea antes otra categoría donde pasar los productos." }) : null,
      el("div", { className: "cat-confirm__actions" }, [
        el("button", { className: "button button--ghost button--small", text: "Cancelar", attrs: { type: "button" }, on: { click: () => { confirming = null; render(); } } }),
        canDelete ? confirm : null,
      ]),
    ]);
  }

  /**
   * Fila de una categoría.
   * @param {CategoryNode} node
   * @param {CategoryNode | null} parent
   * @param {number} index
   * @param {number} total
   * @returns {HTMLElement}
   */
  function row(node, parent, index, total) {
    const input = el("input", {
      className: "input cat-row__name",
      attrs: { type: "text", value: node.name, maxlength: MAX_NAME, "aria-label": parent === null ? "Nombre del departamento" : "Nombre de la subcategoría", "data-cat-id": node.id },
    });
    // Renombrar no repinta (así no se pierde el foco al escribir).
    input.addEventListener("input", () => {
      tree = renameCategory(tree, node.id, input.value);
      issues.textContent = "";
    });

    const count = productCount(node);
    return el("div", { className: parent === null ? "cat-row cat-row--department" : "cat-row" }, [
      input,
      el("span", { className: "cat-row__count mono", text: pluralize(count, "producto", "productos") }),
      rowButton("↑", `Subir ${node.name}`, () => { tree = moveCategory(tree, node.id, -1); render(); }, index === 0),
      rowButton("↓", `Bajar ${node.name}`, () => { tree = moveCategory(tree, node.id, 1); render(); }, index === total - 1),
      moveSelect(node, parent),
      rowButton("Eliminar", `Eliminar ${node.name}`, () => { confirming = node.id; render(); }, false, "cat-row__btn--danger"),
    ]);
  }

  /** Repinta el árbol completo (tras cambios de estructura). */
  function render() {
    list.replaceChildren(...tree.map((department, index) => el("section", { className: "cat-department" }, [
      row(department, null, index, tree.length),
      confirming === department.id ? deleteConfirm(department) : null,
      el("div", { className: "cat-children" }, [
        ...department.children.flatMap((child, childIndex) => [
          row(child, department, childIndex, department.children.length),
          confirming === child.id ? deleteConfirm(child) : null,
        ]).filter((node) => node !== null),
        el("button", {
          className: "link-button cat-add-child",
          text: "+ Añadir subcategoría",
          attrs: { type: "button" },
          on: {
            click: () => {
              const result = addCategory(tree, "Nueva subcategoría", department.id);
              tree = result.tree;
              focusId = result.id;
              createdIds.add(result.id);
              render();
            },
          },
        }),
      ]),
    ])));

    if (focusId !== null) {
      const input = list.querySelector(`[data-cat-id="${CSS.escape(focusId)}"]`);
      if (input instanceof HTMLInputElement) {
        input.focus();
        input.select();
      }
      focusId = null;
    }
  }

  const addDepartment = el("button", { className: "button button--ghost", text: "+ Añadir departamento", attrs: { type: "button" } });
  addDepartment.addEventListener("click", () => {
    const result = addCategory(tree, "Nuevo departamento", null);
    tree = result.tree;
    focusId = result.id;
    createdIds.add(result.id);
    render();
  });

  const form = el("form", { className: "admin-confirm__body", attrs: { method: "dialog" } }, [
    el("h2", { className: "admin-confirm__title", text: "Categorías", attrs: { id: "categories-title" } }),
    el("p", { className: "field__optional", text: "Los departamentos son las secciones principales de la tienda; dentro van las subcategorías. Cambiar un nombre no rompe los enlaces que ya compartiste. Nada se aplica hasta pulsar «Guardar»." }),
    list,
    addDepartment,
    issues,
    el("div", { className: "admin-confirm__actions" }, [
      el("button", { className: "button button--ghost", text: "Cancelar", attrs: { type: "button", value: "cancel" } }),
      el("button", { className: "button", text: "Guardar", attrs: { type: "submit" } }),
    ]),
  ]);
  const dialog = el("dialog", { className: "dialog admin-confirm admin-confirm--categories", attrs: { "aria-labelledby": "categories-title" } }, [form]);

  form.querySelector('button[value="cancel"]')?.addEventListener("click", () => dialog.close());
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const problems = validateTree(tree, products);
    if (problems.length > 0) {
      issues.textContent = problems.join(" ");
      return;
    }
    const before = admin.store.getState();
    const final = rekeyNewCategories(tree, products, createdIds);
    const nextCategories = fromTree(final.tree);
    const productsChanged = final.products.some((product, i) => product !== before.products[i]);
    const unchanged = JSON.stringify(nextCategories) === JSON.stringify(before.categories) && !productsChanged;
    dialog.close();
    if (unchanged) {
      return;
    }
    const previous = admin.replaceCatalog(nextCategories, final.products);
    toast.show("Categorías actualizadas. Publica para que se vean en la tienda.", {
      tone: "success",
      durationMs: 10000,
      action: { label: "Deshacer", onClick: () => admin.replaceCatalog(previous.categories, previous.products) },
    });
  });
  dialog.addEventListener("close", () => dialog.remove());

  render();
  document.body.appendChild(dialog);
  dialog.showModal();
}

/**
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @returns {void}
 */
export function initCategoriesEditor(admin, toast) {
  const button = requireElement("[data-categories]", HTMLButtonElement);
  button.addEventListener("click", () => openCategoriesDialog(admin, toast));
}
