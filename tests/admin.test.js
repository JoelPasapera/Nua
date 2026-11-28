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
import { blankProduct } from "../js/admin/admin-state.js";
import { CATEGORIES, makeProduct } from "./fixtures.js";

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

test("el ZIP generado se descomprime con una herramienta estándar", async () => {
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
