/**
 * @file Pruebas del editor de categorías (operaciones puras sobre el árbol) y de
 * la colocación de la tarjeta del tutorial.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  addCategory,
  canReparent,
  countProducts,
  fromTree,
  moveCategory,
  reassignProducts,
  removeCategory,
  renameCategory,
  reparentCategory,
  rekeyNewCategories,
  toTree,
  validateTree,
} from "../js/admin/categories/category-ops.js";
import { padRect, placeCard } from "../js/admin/tour/tour-position.js";
import { TOUR_STEPS } from "../js/admin/tour/tour-steps.js";

/** Catálogo pequeño: dos departamentos, uno con subcategorías. */
const CATEGORIES = [
  { id: "cuidado", name: "Cuidado personal" },
  { id: "jabones", name: "Jabones", parent: "cuidado" },
  { id: "cremas", name: "Cremas", parent: "cuidado" },
  { id: "hogar", name: "Hogar" },
];

/**
 * Producto mínimo para las pruebas (solo importa la categoría).
 * @param {string} id
 * @param {string} category
 * @returns {any}
 */
function product(id, category) {
  return { id, category, name: id };
}

test("toTree y fromTree hacen el viaje de ida y vuelta sin cambios", () => {
  assert.deepEqual(fromTree(toTree(CATEGORIES)), CATEGORIES);
});

test("renombrar conserva el id (los enlaces ?cat= siguen funcionando)", () => {
  const tree = renameCategory(toTree(CATEGORIES), "jabones", "Jabones artesanales");
  const flat = fromTree(tree);
  assert.equal(flat.find((c) => c.id === "jabones")?.name, "Jabones artesanales");
  // La operación es inmutable.
  assert.equal(CATEGORIES[1].name, "Jabones");
});

test("añadir crea ids únicos a partir del nombre", () => {
  let tree = toTree(CATEGORIES);
  const first = addCategory(tree, "Jabones", "hogar");
  assert.equal(first.id, "jabones-2");
  tree = first.tree;
  const department = addCategory(tree, "Mascotas", null);
  assert.equal(department.id, "mascotas");
  assert.deepEqual(department.tree.map((d) => d.id), ["cuidado", "hogar", "mascotas"]);
  assert.equal(addCategory(tree, "¡¡!!", null).id, "categoria");
});

test("ordenar mueve entre hermanos y no sale de los extremos", () => {
  const tree = toTree(CATEGORIES);
  assert.deepEqual(moveCategory(tree, "cremas", -1)[0].children.map((c) => c.id), ["cremas", "jabones"]);
  assert.deepEqual(moveCategory(tree, "cuidado", 1).map((d) => d.id), ["hogar", "cuidado"]);
  assert.deepEqual(moveCategory(tree, "cuidado", -1).map((d) => d.id), ["cuidado", "hogar"]);
});

test("mover de nivel respeta los dos niveles", () => {
  const tree = toTree(CATEGORIES);
  assert.equal(canReparent(tree, "jabones", "hogar"), true);
  assert.equal(canReparent(tree, "jabones", "cuidado"), false, "ya está ahí");
  assert.equal(canReparent(tree, "cuidado", "hogar"), false, "un departamento con hijos no baja");
  assert.equal(canReparent(tree, "hogar", "cuidado"), true, "un departamento sin hijos sí baja");
  assert.equal(canReparent(tree, "hogar", null), false, "ya es departamento");

  const moved = reparentCategory(tree, "jabones", "hogar");
  assert.deepEqual(moved.find((d) => d.id === "hogar")?.children.map((c) => c.id), ["jabones"]);
  const promoted = reparentCategory(tree, "cremas", null);
  assert.deepEqual(promoted.map((d) => d.id), ["cuidado", "hogar", "cremas"]);
});

test("eliminar un departamento se lleva sus subcategorías y los productos se reasignan", () => {
  const products = [product("a", "jabones"), product("b", "cremas"), product("c", "hogar")];
  const result = removeCategory(toTree(CATEGORIES), "cuidado");
  assert.deepEqual([...result.removed].sort(), ["cremas", "cuidado", "jabones"]);
  const moved = reassignProducts(products, result.removed, "hogar");
  assert.deepEqual(moved.map((p) => p.category), ["hogar", "hogar", "hogar"]);
  assert.equal(moved[2], products[2], "los productos no afectados no se copian");
  assert.deepEqual(validateTree(result.tree, moved), []);
});

test("countProducts cuenta por categoría", () => {
  const counts = countProducts([product("a", "jabones"), product("b", "jabones"), product("c", "hogar")]);
  assert.equal(counts.get("jabones"), 2);
  assert.equal(counts.get("hogar"), 1);
});

test("validateTree detecta vacíos, repetidos y productos huérfanos", () => {
  assert.match(validateTree([], [])[0], /al menos una/);
  let tree = renameCategory(toTree(CATEGORIES), "cremas", "  ");
  assert.ok(validateTree(tree, []).some((issue) => issue.includes("sin nombre")));
  tree = renameCategory(toTree(CATEGORIES), "cremas", "JABONES");
  assert.ok(validateTree(tree, []).some((issue) => issue.includes("repetida")));
  // El mismo nombre en departamentos distintos sí vale.
  tree = addCategory(toTree(CATEGORIES), "Jabones", "hogar").tree;
  assert.deepEqual(validateTree(tree, []), []);
  const orphan = removeCategory(toTree(CATEGORIES), "hogar").tree;
  assert.ok(validateTree(orphan, [product("x", "hogar")]).some((issue) => issue.includes("sin categoría")));
});

test("las categorías nuevas toman el id de su nombre final; las existentes no cambian", () => {
  let tree = renameCategory(toTree(CATEGORIES), "jabones", "Jabones de glicerina");
  const added = addCategory(tree, "Nueva subcategoría", "hogar");
  tree = renameCategory(added.tree, added.id, "Limpieza de cocina");
  const products = [product("a", "jabones"), product("b", added.id)];
  const result = rekeyNewCategories(tree, products, new Set([added.id]));
  const ids = fromTree(result.tree).map((c) => c.id);
  assert.ok(ids.includes("jabones"), "la existente conserva su id aunque cambie de nombre");
  assert.ok(ids.includes("limpieza-de-cocina"));
  assert.ok(!ids.includes(added.id));
  assert.equal(result.products[1].category, "limpieza-de-cocina");
  assert.equal(result.products[0], products[0]);
  // Si el nombre choca con un id existente, se numera.
  const clash = addCategory(toTree(CATEGORIES), "Nuevo departamento", null);
  const renamedClash = renameCategory(clash.tree, clash.id, "Hogar");
  assert.ok(fromTree(rekeyNewCategories(renamedClash, [], new Set([clash.id])).tree).some((c) => c.id === "hogar-2"));
});

/* ------------------------------ Tutorial ------------------------------ */

const VIEWPORT = { width: 1280, height: 800 };
const CARD = { width: 320, height: 200 };

test("la tarjeta va debajo del elemento si cabe", () => {
  const position = placeCard({ top: 100, left: 600, width: 100, height: 40 }, CARD, VIEWPORT);
  assert.equal(position.placement, "below");
  assert.equal(position.top, 152);
  assert.equal(position.left, 490);
});

test("si no cabe debajo, va encima; luego a los lados", () => {
  assert.equal(placeCard({ top: 700, left: 600, width: 100, height: 40 }, CARD, VIEWPORT).placement, "above");
  const tall = placeCard({ top: 20, left: 20, width: 300, height: 760 }, CARD, VIEWPORT);
  assert.equal(tall.placement, "right");
  assert.equal(tall.left, 332);
  const tallRight = placeCard({ top: 20, left: 900, width: 360, height: 760 }, CARD, VIEWPORT);
  assert.equal(tallRight.placement, "left");
});

test("la tarjeta nunca se sale de la ventana", () => {
  const corner = placeCard({ top: 10, left: 1250, width: 20, height: 20 }, CARD, VIEWPORT);
  assert.ok(corner.left + CARD.width <= VIEWPORT.width - 12);
  const huge = placeCard({ top: 0, left: 0, width: 1280, height: 800 }, CARD, VIEWPORT);
  assert.equal(huge.placement, "bottom");
  assert.ok(huge.top + CARD.height <= VIEWPORT.height);
  const phone = placeCard(null, CARD, { width: 300, height: 600 });
  assert.equal(phone.placement, "center");
  assert.equal(phone.left, 12, "en pantallas estrechas queda pegada al margen");
});

test("padRect agranda por igual los cuatro lados", () => {
  assert.deepEqual(padRect({ top: 10, left: 10, width: 50, height: 20 }, 6), { top: 4, left: 4, width: 62, height: 32 });
});

test("los pasos del tutorial tienen título y texto, y empiezan centrados", () => {
  assert.ok(TOUR_STEPS.length >= 10);
  assert.equal(TOUR_STEPS[0].target, null);
  for (const step of TOUR_STEPS) {
    assert.ok(step.title.length > 0 && step.body.length > 0);
  }
  assert.ok(TOUR_STEPS.some((step) => step.target === "[data-categories]"));
});
