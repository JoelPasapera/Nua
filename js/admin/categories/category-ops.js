// @ts-check

/**
 * @file Edición de categorías.
 * Responsabilidad única: renombrar, crear, ordenar, mover y eliminar
 * categorías trabajando sobre un árbol de dos niveles (departamento →
 * subcategorías), y volver a la lista plana que guarda el catálogo.
 * Funciones puras e inmutables: se prueban en Node.
 *
 * Los id no cambian al renombrar: así siguen funcionando los enlaces que ya
 * circulan (#/?cat=shampoo) y los productos no hay que tocarlos.
 */

import { slugify, uniqueSlug } from "../slug.js";

/** @typedef {import("../../types.js").Category} Category */
/** @typedef {import("../../types.js").Product} Product */

/**
 * @typedef {Object} CategoryNode
 * @property {string} id
 * @property {string} name
 * @property {CategoryNode[]} children  Vacío en las subcategorías (solo hay dos niveles).
 */

/** Largo máximo de un nombre (el mismo del formulario de producto). */
export const MAX_NAME = 40;

/**
 * Lista plana → árbol. Una subcategoría cuyo departamento no existe pasa a ser departamento.
 * @param {readonly Category[]} categories
 * @returns {CategoryNode[]}
 */
export function toTree(categories) {
  const ids = new Set(categories.map((category) => category.id));
  /** @type {CategoryNode[]} */
  const roots = [];
  /** @type {Map<string, CategoryNode>} */
  const byId = new Map();
  for (const category of categories) {
    if (category.parent === undefined || !ids.has(category.parent)) {
      const node = { id: category.id, name: category.name, children: [] };
      roots.push(node);
      byId.set(category.id, node);
    }
  }
  for (const category of categories) {
    const parent = category.parent === undefined ? undefined : byId.get(category.parent);
    if (parent !== undefined) {
      parent.children.push({ id: category.id, name: category.name, children: [] });
    }
  }
  return roots;
}

/**
 * Árbol → lista plana, con cada departamento seguido de sus subcategorías.
 * @param {readonly CategoryNode[]} tree
 * @returns {Category[]}
 */
export function fromTree(tree) {
  /** @type {Category[]} */
  const list = [];
  for (const department of tree) {
    list.push({ id: department.id, name: department.name.trim() });
    for (const child of department.children) {
      list.push({ id: child.id, name: child.name.trim(), parent: department.id });
    }
  }
  return list;
}

/**
 * Todos los id del árbol.
 * @param {readonly CategoryNode[]} tree
 * @returns {Set<string>}
 */
export function allIds(tree) {
  return new Set(tree.flatMap((department) => [department.id, ...department.children.map((child) => child.id)]));
}

/**
 * Busca un nodo y su departamento (null si es un departamento).
 * @param {readonly CategoryNode[]} tree
 * @param {string} id
 * @returns {{ node: CategoryNode, parent: CategoryNode | null } | null}
 */
export function findNode(tree, id) {
  for (const department of tree) {
    if (department.id === id) {
      return { node: department, parent: null };
    }
    const child = department.children.find((item) => item.id === id);
    if (child !== undefined) {
      return { node: child, parent: department };
    }
  }
  return null;
}

/**
 * Copia profunda (el árbol es pequeño): cada operación devuelve un árbol nuevo.
 * @param {readonly CategoryNode[]} tree
 * @returns {CategoryNode[]}
 */
function clone(tree) {
  return tree.map((department) => ({ ...department, children: department.children.map((child) => ({ ...child, children: [] })) }));
}

/**
 * @param {readonly CategoryNode[]} tree
 * @param {string} id
 * @param {string} name
 * @returns {CategoryNode[]}
 */
export function renameCategory(tree, id, name) {
  const next = clone(tree);
  const found = findNode(next, id);
  if (found !== null) {
    found.node.name = name.slice(0, MAX_NAME);
  }
  return next;
}

/**
 * Slug de un nombre de categoría; si el nombre no tiene letras ni números, "categoria".
 * @param {string} name
 * @returns {string}
 */
function categorySlug(name) {
  const hasLettersOrDigits = /[\p{L}\p{N}]/u.test(name);
  if (!hasLettersOrDigits) {
    return "categoria";
  }
  return slugify(name);
}

/**
 * Crea una categoría: departamento si parentId es null, si no subcategoría al final de ese departamento.
 * El id sale del nombre ("Cuidado del bebé" → "cuidado-del-bebe") y no choca con ninguno existente.
 * @param {readonly CategoryNode[]} tree
 * @param {string} name
 * @param {string | null} parentId
 * @returns {{ tree: CategoryNode[], id: string }}
 */
export function addCategory(tree, name, parentId) {
  const next = clone(tree);
  const id = uniqueSlug(categorySlug(name), allIds(next));
  const node = { id, name: name.slice(0, MAX_NAME), children: [] };
  if (parentId === null) {
    next.push(node);
  } else {
    const parent = next.find((department) => department.id === parentId);
    if (parent === undefined) {
      throw new Error("El departamento no existe.");
    }
    parent.children.push(node);
  }
  return { tree: next, id };
}

/**
 * Sube (−1) o baja (+1) una categoría entre sus hermanas.
 * @param {readonly CategoryNode[]} tree
 * @param {string} id
 * @param {-1 | 1} delta
 * @returns {CategoryNode[]}
 */
export function moveCategory(tree, id, delta) {
  const next = clone(tree);
  const found = findNode(next, id);
  if (found === null) {
    return next;
  }
  const siblings = found.parent === null ? next : found.parent.children;
  const from = siblings.findIndex((item) => item.id === id);
  const to = from + delta;
  if (to < 0 || to >= siblings.length) {
    return next;
  }
  const [item] = siblings.splice(from, 1);
  siblings.splice(to, 0, item);
  return next;
}

/**
 * ¿Se puede poner la categoría dentro de otro departamento (o hacerla principal con null)?
 * Solo hay dos niveles: un departamento con subcategorías no puede meterse dentro de otro.
 * @param {readonly CategoryNode[]} tree
 * @param {string} id
 * @param {string | null} parentId
 * @returns {boolean}
 */
export function canReparent(tree, id, parentId) {
  const found = findNode(tree, id);
  if (found === null || parentId === id) {
    return false;
  }
  if (parentId === null) {
    return found.parent !== null;
  }
  const target = tree.find((department) => department.id === parentId);
  if (target === undefined || found.parent?.id === parentId) {
    return false;
  }
  return found.node.children.length === 0;
}

/**
 * Mueve una categoría a otro departamento (al final), o la hace principal con null.
 * @param {readonly CategoryNode[]} tree
 * @param {string} id
 * @param {string | null} parentId
 * @returns {CategoryNode[]}
 */
export function reparentCategory(tree, id, parentId) {
  if (!canReparent(tree, id, parentId)) {
    return clone(tree);
  }
  const next = clone(tree);
  const found = /** @type {{ node: CategoryNode, parent: CategoryNode | null }} */ (findNode(next, id));
  const siblings = found.parent === null ? next : found.parent.children;
  siblings.splice(siblings.indexOf(found.node), 1);
  if (parentId === null) {
    next.push({ ...found.node, children: [] });
  } else {
    /** @type {CategoryNode} */ (next.find((department) => department.id === parentId)).children.push({ ...found.node, children: [] });
  }
  return next;
}

/**
 * Elimina una categoría; un departamento se lleva sus subcategorías.
 * @param {readonly CategoryNode[]} tree
 * @param {string} id
 * @returns {{ tree: CategoryNode[], removed: Set<string> }}
 */
export function removeCategory(tree, id) {
  const next = clone(tree);
  const found = findNode(next, id);
  if (found === null) {
    return { tree: next, removed: new Set() };
  }
  const removed = new Set([id, ...found.node.children.map((child) => child.id)]);
  const siblings = found.parent === null ? next : found.parent.children;
  siblings.splice(siblings.indexOf(found.node), 1);
  return { tree: next, removed };
}

/**
 * Cuántos productos hay en cada categoría (sin contar los de sus subcategorías).
 * @param {readonly Product[]} products
 * @returns {Map<string, number>}
 */
export function countProducts(products) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const product of products) {
    counts.set(product.category, (counts.get(product.category) ?? 0) + 1);
  }
  return counts;
}

/**
 * Pasa a otra categoría los productos de las categorías eliminadas.
 * @param {readonly Product[]} products
 * @param {ReadonlySet<string>} removed
 * @param {string} target
 * @returns {Product[]}
 */
export function reassignProducts(products, removed, target) {
  return products.map((product) => (removed.has(product.category) ? { ...product, category: target } : product));
}

/**
 * Problemas que impiden guardar (lista vacía = todo bien).
 * @param {readonly CategoryNode[]} tree
 * @param {readonly Product[]} products
 * @returns {string[]}
 */
export function validateTree(tree, products) {
  /** @type {string[]} */
  const issues = [];
  if (tree.length === 0) {
    issues.push("Debe quedar al menos una categoría.");
  }
  /**
   * @param {readonly CategoryNode[]} siblings
   * @param {string} where
   */
  const checkSiblings = (siblings, where) => {
    /** @type {Set<string>} */
    const seen = new Set();
    for (const node of siblings) {
      const name = node.name.trim();
      if (name === "") {
        issues.push(`Hay una categoría sin nombre ${where}.`);
        continue;
      }
      const key = slugify(name);
      if (seen.has(key)) {
        issues.push(`«${name}» está repetida ${where}.`);
      }
      seen.add(key);
    }
  };
  checkSiblings(tree, "entre los departamentos");
  for (const department of tree) {
    checkSiblings(department.children, `dentro de «${department.name.trim() || "(sin nombre)"}»`);
  }
  const ids = allIds(tree);
  const orphans = products.filter((product) => !ids.has(product.category)).length;
  if (orphans > 0) {
    issues.push(`${orphans} producto(s) quedaron sin categoría.`);
  }
  return issues;
}

/**
 * Da a las categorías creadas en esta edición un id sacado de su nombre final.
 * Al crearse se llaman «Nueva subcategoría»; sin esto su enlace sería
 * ?cat=nueva-subcategoria aunque luego se renombren. Las categorías que ya
 * existían conservan su id para no romper enlaces compartidos.
 * @param {readonly CategoryNode[]} tree
 * @param {readonly Product[]} products
 * @param {ReadonlySet<string>} createdIds
 * @returns {{ tree: CategoryNode[], products: Product[] }}
 */
export function rekeyNewCategories(tree, products, createdIds) {
  const next = clone(tree);
  /** @type {Map<string, string>} */
  const renamed = new Map();
  /** Ids ocupados: los que no se van a recalcular. */
  const taken = new Set([...allIds(next)].filter((id) => !createdIds.has(id)));

  /** @param {CategoryNode} node */
  const rekey = (node) => {
    if (createdIds.has(node.id)) {
      const id = uniqueSlug(categorySlug(node.name), taken);
      if (id !== node.id) {
        renamed.set(node.id, id);
      }
      node.id = id;
    }
    taken.add(node.id);
  };
  for (const department of next) {
    rekey(department);
    department.children.forEach(rekey);
  }

  if (renamed.size === 0) {
    return { tree: next, products: [...products] };
  }
  return {
    tree: next,
    products: products.map((product) => {
      const id = renamed.get(product.category);
      return id === undefined ? product : { ...product, category: id };
    }),
  };
}
