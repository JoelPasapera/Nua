// @ts-check

/**
 * @file Opciones del selector de categoría.
 * Responsabilidad única: construir las opciones de un <select> de categoría,
 * agrupadas por categoría principal. Lo usan el formulario del producto y el
 * diálogo que mueve varios productos a la vez.
 */

import { el } from "../../lib/dom.js";

/** @typedef {import("../../types.js").Category} Category */

/**
 * Opciones del selector de categoría, agrupadas por categoría principal.
 * @param {readonly Category[]} categories
 * @param {string} selected  Id de la categoría elegida ("" si ninguna).
 * @returns {HTMLElement[]}
 */
export function categoryOptions(categories, selected) {
  const departments = categories.filter((category) => category.parent === undefined);
  const groups = departments.map((department) => {
    const children = categories.filter((category) => category.parent === department.id);
    if (children.length === 0) {
      return el("option", { text: department.name, attrs: { value: department.id, selected: department.id === selected } });
    }
    const options = children.map((child) => el("option", { text: child.name, attrs: { value: child.id, selected: child.id === selected } }));
    // Un producto puede haber quedado en un departamento al que luego se le añadieron
    // subcategorías: se ofrece el propio departamento para no perder la selección.
    if (department.id === selected) {
      options.unshift(el("option", { text: `${department.name} (general)`, attrs: { value: department.id, selected: true } }));
    }
    return el("optgroup", { attrs: { label: department.name } }, options);
  });

  if (selected !== "") {
    return groups;
  }
  // Sin categoría elegida, el selector lo dice. Si mostrara la primera de la lista,
  // parecería ya elegida y el producto acabaría en una categoría que no es la suya.
  const placeholder = el("option", { text: "Elige una categoría…", attrs: { value: "", selected: true, disabled: true } });
  return [placeholder, ...groups];
}
