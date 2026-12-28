/**
 * @file Pruebas de la revisión del catálogo: los avisos que no impiden
 * publicar (productos de ejemplo, datos de la tienda, categoría dudosa, nombre
 * corto, nombres repetidos, enlace que no corresponde y descripción vacía).
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { groupNotes, notesOfProduct, reviewCatalog, unseenNotes } from "../js/admin/review/catalog-review.js";
import { createAdminState } from "../js/admin/admin-state.js";
import { validateCatalog } from "../js/admin/catalog-serializer.js";
import { DEFAULT_SETTINGS } from "../js/data/store-settings.js";
import { makeProduct } from "./fixtures.js";

/** Categorías de una tienda de aseo: departamentos con subcategorías. */
const CATEGORIES = [
  { id: "jabones", name: "Jabones y baño" },
  { id: "jabon-barra", name: "Jabones en barra", parent: "jabones" },
  { id: "gel-ducha", name: "Gel de ducha", parent: "jabones" },
  { id: "cabello", name: "Cuidado del cabello" },
  { id: "shampoo", name: "Shampoo", parent: "cabello" },
  { id: "acondicionador", name: "Acondicionador", parent: "cabello" },
  { id: "desodorantes", name: "Desodorantes" },
  { id: "barra", name: "En barra", parent: "desodorantes" },
  { id: "afeitado", name: "Afeitado" },
  { id: "afeitadoras", name: "Afeitadoras", parent: "afeitado" },
  { id: "espumas", name: "Espumas y lociones", parent: "afeitado" },
];

/** Datos de la tienda completos: no generan avisos. */
const COMPLETE_SETTINGS = {
  ...DEFAULT_SETTINGS,
  legal: { businessName: "Tienda de Prueba E.I.R.L.", ruc: "20123456789", address: "Av. Siempre Viva 123, Lima", email: "hola@example.com" },
  purchase: { ...DEFAULT_SETTINGS.purchase, area: "Lima Metropolitana" },
  home: { ...DEFAULT_SETTINGS.home, heading: "Todo para tu aseo,", lead: "Shampoo, jabones y afeitado de las marcas de siempre." },
};

/** Descripción suficiente para no generar aviso. */
const DESCRIPTION = "Limpia sin resecar y deja la piel suave.";

/**
 * Producto propio y completo, salvo lo que se indique.
 * @param {Partial<import("../js/types.js").Product> & { id: string }} overrides
 */
function ownProduct(overrides) {
  return makeProduct({ description: DESCRIPTION, images: [`assets/productos/${overrides.id}/3c546q.webp`], ...overrides });
}

/**
 * Avisos de un tipo, como texto "id: mensaje".
 * @param {import("../js/admin/review/catalog-review.js").ReviewNote[]} notes
 * @param {string} kind
 */
function ofKind(notes, kind) {
  return notes.filter((note) => note.kind === kind).map((note) => `${note.productId}: ${note.message}`);
}

test("un catálogo completo no tiene nada que revisar", () => {
  const products = [
    ownProduct({ id: "p1", name: "Jabón de avena 90 g", slug: "jabon-de-avena-90-g", category: "jabon-barra" }),
    ownProduct({ id: "p2", name: "Shampoo anticaspa 375 ml", slug: "shampoo-anticaspa-375-ml", category: "shampoo" }),
  ];
  assert.deepEqual(reviewCatalog(products, CATEGORIES, COMPLETE_SETTINGS), []);
});

test("productos de ejemplo: un solo aviso, y sus textos no se revisan uno por uno", () => {
  const sample = makeProduct({ id: "p001", name: "X", slug: "otro", description: "", category: "shampoo", images: ["assets/productos/jabon/lavanda.webp", "assets/productos/jabon/grupo.webp"] });
  const second = makeProduct({ id: "p002", name: "Y", description: "", images: ["assets/productos/gel/unica.webp"] });
  const one = reviewCatalog([sample], CATEGORIES, COMPLETE_SETTINGS);
  assert.deepEqual(one.map((note) => [note.kind, note.productId, note.message]), [["samples", null, "Queda 1 producto de ejemplo a la vista en la tienda."]]);

  const two = reviewCatalog([sample, second], CATEGORIES, COMPLETE_SETTINGS);
  assert.deepEqual(two.map((note) => note.message), ["Quedan 2 productos de ejemplo a la vista en la tienda."]);
  // Quitar unos cuantos no debe volver a interrumpir: la firma no depende de cuántos quedan.
  assert.equal(one[0].signature, two[0].signature);
});

test("datos de la tienda: avisa de los datos del negocio y de cómo se compra", () => {
  const notes = reviewCatalog([], CATEGORIES, DEFAULT_SETTINGS);
  assert.deepEqual(notes.map((note) => note.kind), ["store-data", "store-data"]);
  assert.match(notes[0].message, /razón social, RUC, dirección y correo para reclamos/);
  assert.match(notes[1].message, /cómo se compra/);

  // Con la razón social puesta, el aviso cambia (y su firma): es otro aviso.
  const partial = { ...DEFAULT_SETTINGS, legal: { ...DEFAULT_SETTINGS.legal, businessName: "Tienda" } };
  const after = reviewCatalog([], CATEGORIES, partial);
  assert.doesNotMatch(after[0].message, /razón social/);
  assert.notEqual(after[0].signature, notes[0].signature);

  // Basta un dato de compra para que la tienda tenga algo que contar.
  const withHours = { ...COMPLETE_SETTINGS, purchase: { ...DEFAULT_SETTINGS.purchase, hours: "Lunes a sábado" } };
  assert.deepEqual(reviewCatalog([], CATEGORIES, withHours), []);
});

test("categoría dudosa: un shampoo entre los jabones", () => {
  const soap = ownProduct({ id: "p1", name: "Jabón de avena 90 g", slug: "jabon-de-avena-90-g", category: "jabon-barra" });
  const misplaced = ownProduct({ id: "p2", name: "H y S Shampoo x 375", slug: "h-y-s-shampoo-x-375", category: "jabon-barra" });
  const notes = reviewCatalog([soap, misplaced], CATEGORIES, COMPLETE_SETTINGS);
  assert.deepEqual(ofKind(notes, "category"), ["p2: Está en «Jabones en barra», pero por el nombre parece de «Shampoo»."]);
  assert.equal(notes[0].suggestedCategory, "shampoo");
});

test("categoría dudosa: ante la duda, calla", () => {
  /** @param {Partial<import("../js/types.js").Product> & { id: string }} overrides */
  const categoryNotes = (overrides, others = []) => {
    const product = ownProduct({ slug: "", ...overrides });
    return ofKind(reviewCatalog([product, ...others], CATEGORIES, COMPLETE_SETTINGS), "category");
  };

  // El nombre encaja con su categoría (singular y plural cuentan igual).
  assert.deepEqual(categoryNotes({ id: "a", name: "Jabón de coco", category: "jabon-barra" }), []);
  // Encaja con la categoría principal: «Desodorante en barra» está en Desodorantes › En barra.
  assert.deepEqual(categoryNotes({ id: "b", name: "Desodorante clásico", category: "barra" }), []);
  // Encaja por sus palabras clave aunque el nombre sea una marca.
  assert.deepEqual(categoryNotes({ id: "c", name: "Shampoo Sedal", category: "gel-ducha", tags: ["gel", "ducha"] }), []);
  // Se parece a los otros productos de su categoría: «Gel de afeitar» junto a «Espuma de afeitar».
  const foam = ownProduct({ id: "d2", name: "Espuma de afeitar 200 ml", slug: "espuma-de-afeitar-200-ml", category: "espumas" });
  assert.deepEqual(categoryNotes({ id: "d", name: "Gel de afeitar", category: "espumas" }, [foam]), []);
  // Sin ese vecino, «gel» apunta a «Gel de ducha»: es la única señal que hay.
  assert.deepEqual(categoryNotes({ id: "e", name: "Gel de afeitar", category: "espumas" }), ["e: Está en «Espumas y lociones», pero por el nombre parece de «Gel de ducha»."]);
  // El nombre apunta a dos categorías a la vez («barra»): no se sugiere ninguna.
  assert.deepEqual(categoryNotes({ id: "f", name: "Barra hidratante", category: "shampoo" }), []);
  // El nombre no dice nada de ninguna categoría.
  assert.deepEqual(categoryNotes({ id: "g", name: "Prestobarba", category: "afeitadoras" }), []);
  // Sin categoría válida no opina: eso ya lo exige la validación.
  assert.deepEqual(categoryNotes({ id: "h", name: "Shampoo", category: "" }), []);
});

test("nombre: avisa de los que no dicen qué es el producto", () => {
  /** @param {string} name */
  const nameNotes = (name) => ofKind(reviewCatalog([ownProduct({ id: "p1", name, slug: "", category: "shampoo", tags: ["shampoo"] })], CATEGORIES, COMPLETE_SETTINGS), "name");

  assert.deepEqual(nameNotes("H y S"), ["p1: El nombre es muy corto."]);
  assert.deepEqual(nameNotes("Prestobarba"), ["p1: El nombre es muy corto."]);
  assert.deepEqual(nameNotes("Shampoo"), ["p1: El nombre es muy corto."]);
  // Qué es y cuánto trae: suficiente.
  assert.deepEqual(nameNotes("Acondicionador 400 ml"), []);
  assert.deepEqual(nameNotes("H y S Shampoo x 375"), []);
  assert.deepEqual(nameNotes("Jabón de avena"), []);
  // Una copia sin terminar.
  assert.deepEqual(nameNotes("Jabón de avena 90 g (copia)"), ["p1: El nombre todavía termina en «(copia)»."]);
  // Sin nombre no opina: no se puede publicar y ya lo dice la validación.
  assert.deepEqual(nameNotes("   "), []);
});

test("el aviso del nombre explica cómo arreglarlo, pero aparte", () => {
  const [note] = reviewCatalog([ownProduct({ id: "p1", name: "Talco", slug: "talco", category: "shampoo", tags: ["shampoo"] })], CATEGORIES, COMPLETE_SETTINGS);
  assert.equal(note.message, "El nombre es muy corto.");
  assert.match(note.hint ?? "", /tamaño o cantidad/);
});

test("nombres repetidos: iguales aunque cambien tildes, mayúsculas u orden", () => {
  const products = [
    ownProduct({ id: "p1", name: "Jabón de Avena 90 g", slug: "jabon-de-avena-90-g", category: "jabon-barra" }),
    ownProduct({ id: "p2", name: "jabon de avena  90g".replace("90g", "90 g"), slug: "jabon-de-avena-90-g-2", category: "jabon-barra" }),
    ownProduct({ id: "p3", name: "Jabón de avena 120 g", slug: "jabon-de-avena-120-g", category: "jabon-barra" }),
  ];
  const notes = ofKind(reviewCatalog(products, CATEGORIES, COMPLETE_SETTINGS), "duplicate");
  assert.deepEqual(notes, ["p1: Se llama igual que p2.", "p2: Se llama igual que p1."]);
});

test("enlace: avisa solo de los casos claros", () => {
  /**
   * @param {string} name
   * @param {string} slug
   */
  const linkNotes = (name, slug) => ofKind(reviewCatalog([ownProduct({ id: "p1", name, slug, category: "shampoo", tags: ["shampoo"] })], CATEGORIES, COMPLETE_SETTINGS), "link");

  // Se quedó en la primera letra del nombre.
  assert.deepEqual(linkNotes("H y S Shampoo x 375", "h-2"), ["p1: Su enlace es /p/h-2."]);
  assert.deepEqual(linkNotes("Prestobarba x 2", "p"), ["p1: Su enlace es /p/p."]);
  // Habla de otro producto.
  assert.deepEqual(linkNotes("Crema de manos 50 ml", "jabon-de-lavanda"), ["p1: Su enlace es /p/jabon-de-lavanda."]);

  // Corresponde al nombre.
  assert.deepEqual(linkNotes("Jabón de avena 90 g", "jabon-de-avena-90-g"), []);
  // Es el nombre más el número que distingue a dos productos iguales.
  assert.deepEqual(linkNotes("Jabón de avena", "jabon-de-avena-2"), []);
  // Se renombró un poco: cambiar un enlace publicado no compensa.
  assert.deepEqual(linkNotes("Jabón de avena y miel 120 g", "jabon-de-avena"), []);
  assert.deepEqual(linkNotes("Jabón de rosas 90 g", "jabon-de-lavanda-90-g"), []);
  // Un borrador sin nombre todavía no tiene enlace.
  assert.deepEqual(linkNotes("", ""), []);
});

test("descripción: vacía o de relleno", () => {
  /** @param {string} description */
  const descriptionNotes = (description) => ofKind(reviewCatalog([ownProduct({ id: "p1", name: "Shampoo anticaspa 375 ml", slug: "shampoo-anticaspa-375-ml", category: "shampoo", description })], CATEGORIES, COMPLETE_SETTINGS), "description");

  assert.deepEqual(descriptionNotes(""), ["p1: No tiene descripción."]);
  assert.deepEqual(descriptionNotes("  Ejemplo "), ["p1: Su descripción es solo «Ejemplo»."]);
  assert.deepEqual(descriptionNotes("Controla la caspa desde el primer lavado."), []);
});

test("los avisos salen en orden, agrupados, y los ya vistos no interrumpen", () => {
  const sample = makeProduct({ id: "p001", images: ["assets/productos/jabon/lavanda.webp"] });
  const messy = ownProduct({ id: "p2", name: "H y S", slug: "h", category: "shampoo", description: "" });
  const notes = reviewCatalog([messy, sample], CATEGORIES, DEFAULT_SETTINGS);

  // Tres avisos de la tienda: datos del negocio, cómo se compra y la portada de fábrica.
  assert.deepEqual(notes.map((note) => note.kind), ["samples", "store-data", "store-data", "store-data", "name", "link", "description"]);
  const groups = groupNotes(notes);
  assert.deepEqual(groups.map((group) => [group.kind, group.notes.length]), [["samples", 1], ["store-data", 3], ["name", 1], ["link", 1], ["description", 1]]);
  assert.ok(groups.every((group) => group.title !== "" && group.why !== ""));
  assert.deepEqual(notesOfProduct(notes, "p2").map((note) => note.kind), ["name", "link", "description"]);

  // Cada aviso tiene su firma, y todas son distintas.
  const signatures = notes.map((note) => note.signature);
  assert.equal(new Set(signatures).size, signatures.length);

  // Vistos todos, no queda nada nuevo. Si el nombre cambia y sigue siendo corto, ese aviso
  // es nuevo; el del enlace, que no ha cambiado, es el mismo de antes.
  const seen = new Set(signatures);
  assert.deepEqual(unseenNotes(notes, seen), []);
  const renamed = reviewCatalog([{ ...messy, name: "Talco" }, sample], CATEGORIES, DEFAULT_SETTINGS);
  assert.deepEqual(unseenNotes(renamed, seen).map((note) => `${note.kind}: ${note.message}`), ["name: El nombre es muy corto."]);
});

test("un producto nuevo nace sin categoría, y sin elegirla no se puede publicar", () => {
  const admin = createAdminState({ categories: CATEGORIES, products: [] }, DEFAULT_SETTINGS);
  const draft = admin.addProduct();
  assert.equal(draft.category, "");

  admin.updateProduct(draft.id, (product) => ({ ...product, name: "Shampoo anticaspa 375 ml", price: 1700, images: ["a.webp"] }));
  const state = admin.store.getState();
  assert.deepEqual(validateCatalog(state.products, state.categories).map((issue) => issue.message), ["Elige una categoría."]);

  admin.updateProduct(draft.id, (product) => ({ ...product, category: "shampoo" }));
  assert.deepEqual(validateCatalog(admin.store.getState().products, CATEGORIES), []);
});

test("productos ocultos: no cuentan como «de ejemplo a la vista» ni se revisan sus textos", () => {
  const sample = makeProduct({ id: "p001", name: "X", slug: "otro", description: "", category: "shampoo", images: ["assets/productos/jabon/lavanda.webp", "assets/productos/jabon/grupo.webp"] });
  const second = makeProduct({ id: "p002", name: "Y", description: "", images: ["assets/productos/gel/unica.webp"] });
  // Un producto propio con todo por arreglar: nombre corto, sin descripción y en una categoría que no es la suya.
  const draft = ownProduct({ id: "p9", name: "Shampoo", slug: "shampoo", description: "", category: "jabon-barra" });

  // A la vista, todo eso se avisa.
  const shown = reviewCatalog([sample, second, draft], CATEGORIES, COMPLETE_SETTINGS);
  assert.deepEqual(shown.filter((note) => note.kind === "samples").map((note) => note.message), ["Quedan 2 productos de ejemplo a la vista en la tienda."]);
  assert.ok(shown.some((note) => note.productId === "p9"));

  // Ocultos, la tienda no los enseña: no hay nada que avisar.
  const hidden = [sample, second, draft].map((product) => ({ ...product, hidden: true }));
  assert.deepEqual(reviewCatalog(hidden, CATEGORIES, COMPLETE_SETTINGS), []);

  // Con uno de ejemplo oculto y otro no, se cuenta solo el que se ve.
  const mixed = reviewCatalog([{ ...sample, hidden: true }, second], CATEGORIES, COMPLETE_SETTINGS);
  assert.deepEqual(mixed.map((note) => note.message), ["Queda 1 producto de ejemplo a la vista en la tienda."]);
});

test("portada de fábrica: se avisa cuando la tienda ya muestra productos propios", () => {
  const own = ownProduct({ id: "p1", name: "Jabón de avena 90 g", slug: "jabon-de-avena-90-g", category: "jabon-barra" });
  const sample = makeProduct({ id: "p001", name: "X", slug: "otro", images: ["assets/productos/jabon/lavanda.webp", "assets/productos/jabon/grupo.webp"] });
  const factoryHome = { ...COMPLETE_SETTINGS, home: { ...DEFAULT_SETTINGS.home } };

  const notes = reviewCatalog([own], CATEGORIES, factoryHome);
  assert.deepEqual(notes.map((note) => [note.kind, note.signature]), [["store-data", "store-data:home"]]);
  assert.match(notes[0].message, /Portada/);

  // Solo con productos de ejemplo (o con el propio oculto), el texto de fábrica todavía les corresponde.
  assert.deepEqual(reviewCatalog([sample], CATEGORIES, factoryHome).map((note) => note.kind), ["samples"]);
  assert.deepEqual(reviewCatalog([{ ...own, hidden: true }], CATEGORIES, factoryHome), []);
  // Con el titular o la presentación cambiados, ya no hay aviso.
  assert.deepEqual(reviewCatalog([own], CATEGORIES, COMPLETE_SETTINGS), []);
  const onlyLead = { ...factoryHome, home: { ...DEFAULT_SETTINGS.home, lead: "Shampoo y jabones de las marcas de siempre." } };
  assert.deepEqual(reviewCatalog([own], CATEGORIES, onlyLead), []);
});
