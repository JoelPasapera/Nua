/**
 * @file Pruebas del reparto de fotos en lote: a qué producto va cada archivo
 * según su nombre, en qué orden quedan y cómo cambia el catálogo.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { comparePhotoOrder, matchPhotos, withNewPhotos } from "../js/admin/bulk/photo-match.js";
import { makeProduct } from "./fixtures.js";

const PRODUCTS = [
  makeProduct({ id: "p001", slug: "jabon-artesanal-en-barra", name: "Jabón artesanal en barra 100 g", brand: "Núa Botánica" }),
  makeProduct({ id: "p002", slug: "jabon-exfoliante-de-cafe", name: "Jabón exfoliante de café 120 g", brand: "Núa Botánica" }),
  makeProduct({ id: "p010", slug: "acondicionador", name: "Acondicionador 400 ml", brand: "Núa Botánica" }),
  makeProduct({ id: "p039", slug: "p", name: "Prestobarba", brand: "Gillette" }),
  makeProduct({ id: "p041", slug: "head-shoulders", name: "Head & Shoulders", brand: "Head & Shoulders" }),
  makeProduct({ id: "p042", slug: "h-2", name: "H y S Shampoo x 375", brand: "H y S" }),
  makeProduct({ id: "p050", slug: "shampoo-de-romero-400-ml", name: "Shampoo de romero 400 ml", brand: "Núa Botánica" }),
  makeProduct({ id: "p051", slug: "shampoo-de-romero-750-ml", name: "Shampoo de romero 750 ml", brand: "Núa Botánica" }),
];

/**
 * Resultado de un archivo, como texto corto: "p039 code 2".
 * @param {string} fileName
 */
function match(fileName) {
  const [result] = matchPhotos([fileName], PRODUCTS);
  return result.productId === null ? "sin producto" : `${result.productId} ${result.reason} ${result.order}`;
}

test("por el código del producto, con o sin número de orden", () => {
  assert.equal(match("p039.jpg"), "p039 code 0");
  assert.equal(match("P039.JPG"), "p039 code 0");
  assert.equal(match("p039-2.jpg"), "p039 code 2");
  assert.equal(match("p039_3.png"), "p039 code 3");
  assert.equal(match("p039 (4).jpeg"), "p039 code 4");
  assert.equal(match("p039 frente.webp"), "p039 code 0");
  assert.equal(match("foto p041 2.jpg"), "p041 code 2");
  // Un código que no existe no cuenta, y dos códigos a la vez no dicen cuál.
  assert.equal(match("p999.jpg"), "sin producto");
  assert.equal(match("p039-p041.jpg"), "sin producto");
});

test("por el enlace o por el nombre del producto", () => {
  assert.equal(match("jabon-artesanal-en-barra.jpg"), "p001 link 0");
  assert.equal(match("jabon-artesanal-en-barra-2.jpg"), "p001 link 2");
  assert.equal(match("Jabón exfoliante de café 120 g.png"), "p002 name 0");
  assert.equal(match("Jabón exfoliante de café 120 g (3).png"), "p002 name 3");
  assert.equal(match("head-shoulders_1.jpg"), "p041 link 1");
  // El número del final es el tamaño, no el orden: el nombre entero ya coincide.
  assert.equal(match("shampoo-de-romero-400-ml.jpg"), "p050 link 0");
  assert.equal(match("Acondicionador 400 ml.jpg"), "p010 name 0");
});

test("por parecido, solo si un producto destaca", () => {
  assert.equal(match("exfoliante cafe.jpg"), "p002 similar 0");
  assert.equal(match("prestobarba gillette.jpg"), "p039 similar 0");
  assert.equal(match("shampoo romero 750.jpg"), "p051 similar 0");
  assert.equal(match("IMG acondicionador 2.jpg"), "p010 similar 2");
  // Dos productos igual de parecidos: no se elige ninguno.
  assert.equal(match("shampoo romero.jpg"), "sin producto");
  assert.equal(match("jabon.jpg"), "sin producto");
  // Una cifra en común no basta para saber de qué producto es.
  assert.equal(match("400.jpg"), "sin producto");
});

test("los nombres que ponen las cámaras y los teléfonos quedan sin producto", () => {
  for (const fileName of ["IMG_20261130_101523.jpg", "DSC01234.JPG", "WhatsApp Image 2026-11-30 at 10.15.23.jpeg", "PXL_20261130_151523456.jpg", "foto.png", "1.jpg", ""]) {
    assert.equal(match(fileName), "sin producto", fileName);
  }
});

test("dos productos con el mismo nombre no se adivinan", () => {
  const twins = [makeProduct({ id: "a", slug: "talco", name: "Talco" }), makeProduct({ id: "b", slug: "talco-2", name: "Talco" })];
  // «talco» es a la vez el enlace del primero: ahí sí hay una respuesta.
  assert.equal(matchPhotos(["talco.jpg"], twins)[0].productId, "a");
  assert.equal(matchPhotos(["Talco fino.jpg"], twins)[0].productId, null);
});

test("las fotos de un producto se ordenan por su número y luego por nombre", () => {
  const files = [
    { fileName: "p039-10.jpg", order: 10 },
    { fileName: "p039-2.jpg", order: 2 },
    { fileName: "p039 lado.jpg", order: 0 },
    { fileName: "p039.jpg", order: 0 },
    { fileName: "foto10.jpg", order: 0 },
    { fileName: "foto9.jpg", order: 0 },
  ];
  assert.deepEqual([...files].sort(comparePhotoOrder).map((file) => file.fileName), ["foto9.jpg", "foto10.jpg", "p039 lado.jpg", "p039.jpg", "p039-2.jpg", "p039-10.jpg"]);
});

test("las fotos nuevas se añaden detrás de las que ya había", () => {
  const product = makeProduct({ id: "p1", images: ["assets/productos/p1/1aaaaa.webp"] });
  const other = makeProduct({ id: "p2", images: ["assets/productos/p2/2bbbbb.webp"] });
  const products = [product, other];
  const next = withNewPhotos(products, new Map([["p1", ["assets/productos/p1/3ccccc.webp", "assets/productos/p1/4ddddd.webp"]]]), false);

  assert.deepEqual(next[0].images, ["assets/productos/p1/1aaaaa.webp", "assets/productos/p1/3ccccc.webp", "assets/productos/p1/4ddddd.webp"]);
  assert.equal(next[1], other, "un producto sin fotos nuevas no se toca");
  assert.deepEqual(product.images, ["assets/productos/p1/1aaaaa.webp"], "la lista original no cambia");
});

test("al reemplazar, o si eran de ejemplo, las fotos anteriores se quitan", () => {
  const own = makeProduct({
    id: "p1",
    images: ["assets/productos/p1/1aaaaa.webp", "assets/productos/p1/2bbbbb.webp"],
    variantName: "Aroma",
    variants: [{ id: "a", label: "Coco", image: "assets/productos/p1/2bbbbb.webp" }, { id: "b", label: "Menta" }],
  });
  const replaced = withNewPhotos([own], new Map([["p1", ["assets/productos/p1/9zzzzz.webp"]]]), true);
  assert.deepEqual(replaced[0].images, ["assets/productos/p1/9zzzzz.webp"]);
  // La variante que usaba una foto quitada se queda sin foto, no con una ruta rota.
  assert.deepEqual(replaced[0].variants, [{ id: "a", label: "Coco" }, { id: "b", label: "Menta" }]);

  // Un producto de ejemplo deja atrás sus fotos de muestra aunque no se pida reemplazar.
  const sample = makeProduct({ id: "p2", images: ["assets/productos/jabon/lavanda.webp", "assets/productos/jabon/grupo.webp"] });
  const mixed = makeProduct({ id: "p3", images: ["assets/productos/gel/aloe.webp", "assets/productos/gel/5k486l.fondo.webp"] });
  const added = withNewPhotos([sample, mixed], new Map([["p2", ["assets/productos/jabon/7yyyyy.webp"]], ["p3", ["assets/productos/gel/8xxxxx.webp"]]]), false);
  assert.deepEqual(added[0].images, ["assets/productos/jabon/7yyyyy.webp"]);
  assert.deepEqual(added[1].images, ["assets/productos/gel/5k486l.fondo.webp", "assets/productos/gel/8xxxxx.webp"]);
});
