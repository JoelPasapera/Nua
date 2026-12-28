/**
 * @file Pruebas del núcleo del panel de administración: slugs, ZIP, validación
 * y serialización del catálogo.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

import { nextProductId, slugify, uniqueSlug } from "../js/admin/slug.js";
import { crc32, createZip } from "../js/admin/zip-writer.js";
import { referencedImages, serializeCatalog, validateCatalog } from "../js/admin/catalog-serializer.js";
import { thumbOf } from "../js/admin/image-store.js";
import { blankProduct, createAdminState } from "../js/admin/admin-state.js";
import { DEFAULT_SETTINGS } from "../js/data/store-settings.js";
import { CATEGORIES, makeProduct } from "./fixtures.js";
import { skipWithout } from "./helpers/tools.js";

/* ---------------------------- Slugs ---------------------------- */

test("slugify quita tildes, símbolos y espacios", () => {
  assert.equal(slugify("Jabón de Café 120 g"), "jabon-de-cafe-120-g");
  assert.equal(slugify("  ¡Toalla 70×140!  "), "toalla-70-140");
  assert.equal(slugify("???"), "producto");
});

test("uniqueSlug añade un número si ya existe", () => {
  assert.equal(uniqueSlug("jabon", new Set(["jabon", "jabon-2"])), "jabon-3");
  assert.equal(uniqueSlug("nuevo", new Set(["jabon"])), "nuevo");
});

test("nextProductId sigue la numeración existente", () => {
  assert.equal(nextProductId(["p001", "p009", "x"]), "p010");
  assert.equal(nextProductId([]), "p001");
});

/* ---------------------------- ZIP ---------------------------- */

test("crc32 coincide con zlib", () => {
  const bytes = new TextEncoder().encode("Núa: aseo personal");
  assert.equal(crc32(bytes), zlib.crc32(bytes));
});

test("el ZIP generado se descomprime con una herramienta estándar", { skip: skipWithout("python") }, async () => {
  const zip = await createZip([
    { path: "data/catalogo.json", data: new Blob(['{"ok":true}']) },
    { path: "assets/productos/jabón/1.webp", data: new Blob([new Uint8Array([1, 2, 3])]) },
  ]);
  const file = join(tmpdir(), `nua-test-${Date.now()}.zip`);
  writeFileSync(file, Buffer.from(await zip.arrayBuffer()));

  const script = "import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print('|'.join(z.namelist())); print(z.read('data/catalogo.json').decode())";
  const output = execFileSync("python3", ["-c", script, file], { encoding: "utf8" }).trim().split("\n");
  assert.equal(output[0], "data/catalogo.json|assets/productos/jabón/1.webp");
  assert.equal(output[1], '{"ok":true}');
});

/* ---------------------------- Validación ---------------------------- */

const valid = makeProduct({ id: "p001", slug: "jabon", category: "cocina", images: ["assets/productos/jabon/a.webp"] });

test("un producto completo no tiene problemas", () => {
  assert.deepEqual(validateCatalog([valid], CATEGORIES), []);
});

test("un producto nuevo vacío lista lo que falta", () => {
  const blank = blankProduct("p002", "no-existe");
  const messages = validateCatalog([blank], CATEGORIES).map((issue) => issue.message);
  assert.ok(messages.includes("Falta el nombre."));
  assert.ok(messages.includes("El precio debe ser mayor que cero."));
  assert.ok(messages.includes("Elige una categoría."));
  assert.ok(messages.includes("Sube al menos una foto."));
});

test("detecta precio anterior menor, slug repetido y variantes repetidas", () => {
  const cheapBefore = { ...valid, id: "p003", compareAt: 500 };
  const sameSlug = { ...valid, id: "p004" };
  const twins = { ...valid, id: "p005", slug: "otro", variants: [{ id: "a", label: "Coco" }, { id: "b", label: "coco" }] };
  const messages = validateCatalog([cheapBefore, sameSlug, twins], CATEGORIES).map((issue) => issue.message).join(" ");
  assert.match(messages, /precio anterior/);
  assert.match(messages, /mismo nombre de enlace/);
  assert.match(messages, /mismo nombre\./);
});

/* ---------------------------- Serialización ---------------------------- */

test("serializeCatalog deduce miniaturas y omite lo vacío", () => {
  const product = {
    ...valid,
    images: ["assets/productos/jabon/a.webp", "assets/productos/jabon/b.webp"],
    specs: /** @type {Array<[string, string]>} */ ([["Peso", "100 g"], ["", ""]]),
    variantName: "Aroma",
    variants: [
      { id: "lavanda", label: "Lavanda", color: "#7f6bbd", image: "assets/productos/jabon/b.webp" },
      { id: "coco", label: "Coco" },
    ],
  };
  const json = JSON.parse(serializeCatalog([product], CATEGORIES));
  const out = json.products[0];
  assert.equal(out.thumbnail, "assets/productos/jabon/a-min.webp");
  assert.equal(out.hoverThumbnail, "assets/productos/jabon/b-min.webp");
  assert.deepEqual(out.specs, [["Peso", "100 g"]]);
  assert.equal(out.variants[0].thumbnail, "assets/productos/jabon/b-min.webp");
  assert.equal(out.variants[1].image, undefined);
  assert.equal(json.categories.length, CATEGORIES.length);
});

test("referencedImages incluye fotos grandes y miniaturas", () => {
  const paths = referencedImages([valid]);
  assert.ok(paths.has("assets/productos/jabon/a.webp"));
  assert.ok(paths.has(thumbOf("assets/productos/jabon/a.webp")));
  assert.equal(thumbOf("x/y.png"), "x/y-min.png");
});

test("al editar, las fotos de las variantes se suman a la galería sin cambiar el orden", async () => {
  const { normalizeForEditing } = await import("../js/admin/admin-state.js");
  const product = makeProduct({
    id: "p010",
    images: ["a/coco.webp", "a/grupo.webp"],
    variantName: "Aroma",
    variants: [
      { id: "coco", label: "Coco", image: "a/coco.webp" },
      { id: "menta", label: "Menta", image: "a/menta.webp" },
    ],
  });
  const normalized = normalizeForEditing(product);
  assert.deepEqual(normalized.images, ["a/coco.webp", "a/grupo.webp", "a/menta.webp"]);
  assert.deepEqual(validateCatalog([{ ...normalized, slug: "x", category: "cocina" }], CATEGORIES), []);
});

/* ---------------------------- Estado del panel ---------------------------- */

test("el enlace de un producto nuevo sigue al nombre completo, no a la primera letra", () => {
  const published = makeProduct({ id: "p001", slug: "jabon-de-avena", name: "Jabón de avena" });
  const admin = createAdminState({ categories: CATEGORIES, products: [published] }, DEFAULT_SETTINGS);
  const draft = admin.addProduct();
  assert.equal(admin.isDraft(draft.id), true);

  // Se escribe el nombre letra a letra, como en el formulario.
  let typed = "";
  for (const char of "Jabón de coco 100 g") {
    typed += char;
    admin.updateProduct(draft.id, (product) => ({ ...product, name: typed }));
  }
  assert.equal(admin.selected()?.slug, "jabon-de-coco-100-g");

  // Un nombre igual al de otro producto no repite el enlace; borrarlo lo deja vacío.
  admin.updateProduct(draft.id, (product) => ({ ...product, name: "Jabón de avena" }));
  assert.equal(admin.selected()?.slug, "jabon-de-avena-2");
  admin.updateProduct(draft.id, (product) => ({ ...product, name: "  " }));
  assert.equal(admin.selected()?.slug, "");
});

test("el enlace de un producto ya publicado no cambia al renombrarlo", () => {
  const published = makeProduct({ id: "p001", slug: "jabon-de-avena", name: "Jabón de avena" });
  const admin = createAdminState({ categories: CATEGORIES, products: [published] }, DEFAULT_SETTINGS);
  admin.updateProduct("p001", (product) => ({ ...product, name: "Jabón de avena y miel 120 g" }));
  assert.equal(admin.store.getState().products[0].slug, "jabon-de-avena");
  assert.equal(admin.isDraft("p001"), false);

  // Un borrador queda fijo en cuanto se publica.
  const draft = admin.addProduct();
  admin.updateProduct(draft.id, (product) => ({ ...product, name: "Peine de madera" }));
  admin.markSaved(admin.store.getState());
  admin.updateProduct(draft.id, (product) => ({ ...product, name: "Peine" }));
  assert.equal(admin.selected()?.slug, "peine-de-madera");
});

test("lo que se cambia mientras se publica sigue pendiente", () => {
  const admin = createAdminState({ categories: CATEGORIES, products: [makeProduct({ id: "p001" })] }, DEFAULT_SETTINGS);
  admin.updateProduct("p001", (product) => ({ ...product, price: 1500 }));
  const publishing = admin.store.getState();

  // Sin cambios entre medias: todo quedó guardado.
  assert.equal(admin.markSaved(publishing), true);
  assert.equal(admin.store.getState().dirty, false);

  // Con un cambio durante la publicación: no se da por guardado.
  admin.updateProduct("p001", (product) => ({ ...product, price: 1600 }));
  const second = admin.store.getState();
  admin.updateProduct("p001", (product) => ({ ...product, price: 1700 }));
  assert.equal(admin.markSaved(second), false);
  assert.equal(admin.store.getState().dirty, true);
});

test("el enlace de un producto publicado solo cambia cuando se pide rehacerlo con su nombre", () => {
  // Como los que quedaron con una sola letra: «p» en lugar de «prestobarba».
  const razor = makeProduct({ id: "p039", slug: "p", name: "Prestobarba" });
  const shampoo = makeProduct({ id: "p040", slug: "h", name: "H y S" });
  const other = makeProduct({ id: "p041", slug: "prestobarba-2", name: "Otra cosa" });
  const admin = createAdminState({ categories: CATEGORIES, products: [razor, shampoo, other] }, DEFAULT_SETTINGS);

  // El panel sabe qué enlace le tocaría, sin cambiar nada todavía.
  assert.equal(admin.slugFromName("p039"), "prestobarba");
  assert.equal(admin.store.getState().products[0].slug, "p");
  assert.equal(admin.store.getState().dirty, false);

  // Al pedirlo, el enlace sigue al nombre y el cambio queda pendiente de publicar.
  assert.equal(admin.regenerateSlug("p039"), true);
  assert.equal(admin.store.getState().products[0].slug, "prestobarba");
  assert.equal(admin.store.getState().dirty, true);
  assert.equal(admin.regenerateSlug("p040"), true);
  assert.equal(admin.store.getState().products[1].slug, "h-y-s");

  // Si ya coincide con el nombre no hay nada que rehacer, y nunca repite el enlace de otro producto.
  assert.equal(admin.regenerateSlug("p039"), false);
  admin.updateProduct("p041", (product) => ({ ...product, name: "Prestobarba" }));
  assert.equal(admin.store.getState().products[2].slug, "prestobarba-2");
  assert.equal(admin.slugFromName("p041"), "prestobarba-2");
  assert.equal(admin.regenerateSlug("p041"), false);

  // Sin nombre, o con un producto que no existe, no se toca nada.
  admin.updateProduct("p040", (product) => ({ ...product, name: " " }));
  assert.equal(admin.slugFromName("p040"), "");
  assert.equal(admin.regenerateSlug("p040"), false);
  assert.equal(admin.store.getState().products[1].slug, "h-y-s");
  assert.equal(admin.regenerateSlug("no-existe"), false);
});

/* ---------------------------- Variantes: precio propio, agotado y precio por mayor ---------------------------- */

test("el catálogo guarda el precio propio y el agotado de cada variante, y el precio por mayor", () => {
  const product = makeProduct({
    id: "p1",
    slug: "shampoo",
    price: 1700,
    images: ["assets/productos/shampoo/a.webp", "assets/productos/shampoo/b.webp"],
    variantName: "Tipo",
    variants: [
      { id: "hidratacion", label: " Hidratación ", image: "assets/productos/shampoo/b.webp" },
      { id: "chico", label: "180 ml", price: 1000 },
      { id: "men", label: "Men", soldOut: true },
    ],
    wholesale: [{ minQty: 6, price: 1600 }, { minQty: 12, price: 1500 }],
  });
  assert.deepEqual(validateCatalog([product], CATEGORIES), []);

  const saved = JSON.parse(serializeCatalog([product], CATEGORIES)).products[0];
  assert.deepEqual(saved.variants, [
    { id: "hidratacion", label: "Hidratación", image: "assets/productos/shampoo/b.webp", thumbnail: thumbOf("assets/productos/shampoo/b.webp") },
    { id: "chico", label: "180 ml", price: 1000 },
    { id: "men", label: "Men", soldOut: true },
  ]);
  assert.deepEqual(saved.wholesale, [{ minQty: 6, price: 1600 }, { minQty: 12, price: 1500 }]);

  // Un producto sin nada de esto no gana claves vacías.
  const plain = JSON.parse(serializeCatalog([makeProduct({ id: "p2" })], CATEGORIES)).products[0];
  assert.equal("wholesale" in plain, false);
  assert.equal("variants" in plain, false);
});

test("el panel avisa de un precio propio o un precio por mayor mal puestos", () => {
  /** @param {Partial<import("../js/types.js").Product>} changes */
  const issuesOf = (changes) => validateCatalog([makeProduct({ id: "p1", price: 1700, ...changes })], CATEGORIES).map((issue) => issue.message);

  assert.deepEqual(
    issuesOf({ variants: [{ id: "a", label: "A", price: 0 }, { id: "b", label: "B" }] }),
    ["El precio propio de «A» debe ser mayor que 0 (o déjalo vacío para usar el del producto)."],
  );
  assert.deepEqual(issuesOf({ wholesale: [{ minQty: 1, price: 1600 }] }), ["Precio por mayor: la cantidad mínima debe ser 2 o más."]);
  assert.deepEqual(issuesOf({ wholesale: [{ minQty: 6, price: 1700 }] }), ["Precio por mayor: debe ser menor que el precio normal del producto."]);
  assert.deepEqual(issuesOf({ wholesale: [{ minQty: 6, price: 1600 }, { minQty: 6, price: 1500 }] }), ["Precio por mayor: cada escalón debe pedir más unidades que el anterior."]);
  assert.deepEqual(issuesOf({ wholesale: [{ minQty: 6, price: 1600 }, { minQty: 12, price: 1600 }] }), ["Precio por mayor: cada escalón debe costar menos que el anterior."]);
  // En oferta, el precio por mayor se compara con el precio normal (el tachado), no con el rebajado.
  assert.deepEqual(issuesOf({ price: 1500, compareAt: 1700, wholesale: [{ minQty: 6, price: 1600 }] }), []);
});
