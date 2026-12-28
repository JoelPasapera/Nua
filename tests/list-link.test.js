// @ts-check

/**
 * @file Pruebas del enlace de una lista ya armada: cómo se escribe «Mi lista»
 * en una dirección, cómo se vuelve a leer (también si llega cortada o
 * retocada) y qué se ofrece de ella con el catálogo de hoy.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { buildListHash, parseHash } from "../js/core/router.js";
import { DEFAULT_MAX_PER_LINE, MAX_ORDER_LINES, MAX_PER_LINE_CAP } from "../js/data/commerce-rules.js";
import { createCatalogRepository } from "../js/domain/catalog-repository.js";
import { resolveCart } from "../js/domain/cart.js";
import { decodeListCode, encodeListCode, sharedListNotes, sharedListOffer } from "../js/domain/list-link.js";
import { alreadyInList } from "../js/domain/reorder.js";
import { CATEGORIES, makeProduct } from "./fixtures.js";

/** Máximo de unidades por línea con el que se prueba: el de fábrica. */
const LIMIT = DEFAULT_MAX_PER_LINE;

const soap = makeProduct({
  id: "p005",
  name: "Jabón",
  price: 2190,
  stock: 30,
  variants: [{ id: "coco", label: "Coco" }, { id: "menta", label: "Menta" }, { id: "rosa", label: "Rosa", soldOut: true }],
  wholesale: [{ minQty: 6, price: 2000 }],
});
const towel = makeProduct({ id: "p039", name: "Toalla", price: 1500, stock: 2 });
const soldOut = makeProduct({ id: "p040", name: "Agotado", stock: 0 });
const repository = createCatalogRepository([soap, towel, soldOut], CATEGORIES);

/**
 * @param {Array<[string, string, number]>} lines  [producto, variante, cantidad]
 * @returns {import("../js/types.js").CartLine[]}
 */
function list(lines) {
  return lines.map(([productId, variantId, qty]) => ({ productId, variantId, qty }));
}

test("una lista se escribe como dirección: un tramo por línea, sin la variante única", () => {
  const code = encodeListCode(list([["p005", "coco", 4], ["p005", "menta", 2], ["p039", "unica", 2]]));
  assert.equal(code, "p005.coco.4/p005.menta.2/p039.2");

  // Ida y vuelta: se lee exactamente lo que se escribió.
  assert.deepEqual(decodeListCode(/** @type {string} */ (code)), {
    lines: list([["p005", "coco", 4], ["p005", "menta", 2], ["p039", "unica", 2]]),
    incomplete: false,
  });

  // Una lista vacía no tiene enlace; una con más líneas de las que admite un pedido, tampoco.
  assert.equal(encodeListCode([]), null);
  const long = Array.from({ length: MAX_ORDER_LINES + 1 }, (_, index) => ({ productId: `p${index}`, variantId: "unica", qty: 1 }));
  assert.equal(encodeListCode(long), null);
  assert.notEqual(encodeListCode(long.slice(0, MAX_ORDER_LINES)), null);
});

test("el enlace solo lleva letras, cifras, guiones, puntos y barras, aunque los identificadores sean raros", () => {
  const odd = list([["jabón de café", "50% *extra*", 1], ["a.b/c", "x_y~z", 2], ["p(1)", "it's!", 3], ["p1", "100", 4]]);
  const code = /** @type {string} */ (encodeListCode(odd));
  // Nada que una app de mensajería corte o tome por formato: ni espacios, ni * _ ~ ( ) ' !
  assert.match(code, /^[A-Za-z0-9%\-./]+$/);
  assert.deepEqual(decodeListCode(code), { lines: odd, incomplete: false });

  // Dentro de la dirección de la tienda sigue siendo una sola ruta.
  const route = parseHash(buildListHash(code));
  assert.equal(route.name, "list");
  assert.equal(route.name === "list" ? route.code : "", code);
});

test("el enrutador reconoce el enlace de lista y no lo confunde con el catálogo ni con una ficha", () => {
  const route = parseHash("#/lista/p005.coco.4/p039.2");
  assert.deepEqual({ name: route.name, code: route.name === "list" ? route.code : null }, { name: "list", code: "p005.coco.4/p039.2" });
  assert.equal(buildListHash("p005.coco.4/p039.2"), "#/lista/p005.coco.4/p039.2");

  // Sin lista detrás no hay nada que ofrecer: es el catálogo.
  assert.equal(parseHash("#/lista/").name, "catalog");
  assert.equal(parseHash("#/lista").name, "catalog");
  // Lo que venga tras «?» (parámetros de campaña) no es parte de la lista.
  const tagged = parseHash("#/lista/p039.2?utm_source=whatsapp");
  assert.equal(tagged.name === "list" ? tagged.code : "", "p039.2");
  // Las otras rutas siguen igual.
  assert.equal(parseHash("#/producto/jabon").name, "product");
  assert.equal(parseHash("#/?cat=jabones").name, "catalog");
});

test("un enlace cortado o retocado se lee hasta donde se entiende, y se avisa", () => {
  // Cantidades mal escritas, tramos con datos de más o de menos, y un «%» cortado.
  const messy = decodeListCode("p005.coco.4/p039/p039.0/p039.-2/p039.2x/p039.1.5.2.3/.2/p005..2/p005.%E0%A4.1/p039.2/");
  assert.deepEqual(messy.lines, list([["p005", "coco", 4], ["p039", "unica", 2]]));
  assert.equal(messy.incomplete, true);

  // Vacío o solo barras: nada, y sin avisos falsos.
  assert.deepEqual(decodeListCode(""), { lines: [], incomplete: false });
  assert.deepEqual(decodeListCode("//"), { lines: [], incomplete: false });

  // Una cantidad disparatada se recorta al tope que cualquier tienda puede fijar.
  assert.equal(decodeListCode("p005.coco.99999999999999999999").lines[0].qty, MAX_PER_LINE_CAP);

  // Más líneas de las que admite un pedido: se leen las primeras y se avisa.
  const many = Array.from({ length: MAX_ORDER_LINES + 5 }, (_, index) => `p${index}.1`).join("/");
  const capped = decodeListCode(many);
  assert.equal(capped.lines.length, MAX_ORDER_LINES);
  assert.equal(capped.incomplete, true);
});

test("de una lista compartida se ofrece lo que hoy se puede llevar, a precios de hoy", () => {
  // Todo disponible: se ofrece tal cual, y el precio por mayor sale del catálogo, no del enlace.
  const whole = sharedListOffer("p005.coco.4/p005.menta.2/p039.2", repository, LIMIT);
  assert.deepEqual(whole, {
    lines: list([["p005", "coco", 4], ["p005", "menta", 2], ["p039", "unica", 2]]),
    units: 8,
    missingUnits: 0,
    incomplete: false,
  });
  assert.deepEqual(sharedListNotes(/** @type {NonNullable<typeof whole>} */ (whole)), []);
  const priced = resolveCart(/** @type {NonNullable<typeof whole>} */ (whole).lines, repository);
  assert.deepEqual(priced.map((line) => line.unitPrice), [2000, 2000, 1500]);

  // Un producto que ya no existe, uno agotado, un tipo agotado y más unidades de las que quedan.
  const partial = sharedListOffer("p999.3/p040.1/p005.rosa.2/p039.5/p005.coco.1", repository, LIMIT);
  assert.deepEqual(partial, {
    lines: list([["p039", "unica", 2], ["p005", "coco", 1]]),
    units: 3,
    missingUnits: 9,
    incomplete: false,
  });
  assert.deepEqual(sharedListNotes(/** @type {NonNullable<typeof partial>} */ (partial)), ["9 unidades de esta lista ya no están disponibles."]);

  // El máximo por producto de la tienda también recorta, y las líneas repetidas se unen.
  const clamped = sharedListOffer("p005.coco.15/p005.coco.15", repository, LIMIT);
  assert.deepEqual(clamped?.lines, list([["p005", "coco", LIMIT]]));
  assert.equal(clamped?.missingUnits, 30 - LIMIT);
  const roomy = sharedListOffer("p005.coco.15/p005.coco.15", repository, 48);
  assert.deepEqual(roomy?.lines, list([["p005", "coco", 30]]));

  // Una sola unidad que falta se dice en singular; un enlace cortado, también se dice.
  const oneShort = sharedListOffer("p039.3/p005.coc", repository, LIMIT);
  assert.deepEqual(sharedListNotes(/** @type {NonNullable<typeof oneShort>} */ (oneShort)), [
    "1 unidad de esta lista ya no está disponible.",
    "El enlace llegó incompleto: puede faltar algún producto.",
  ]);

  // Si no queda nada que llevar, no hay oferta.
  assert.equal(sharedListOffer("p999.3/p040.1", repository, LIMIT), null);
  assert.equal(sharedListOffer("basura", repository, LIMIT), null);
  assert.equal(sharedListOffer("", repository, LIMIT), null);
});

test("un tipo que ya no existe pasa al primero disponible, como en la lista guardada", () => {
  // La forma corta (sin variante) en un producto que ahora tiene tipos: va al primero.
  const offer = sharedListOffer("p005.2/p005.lavanda.1", repository, LIMIT);
  assert.deepEqual(offer?.lines, list([["p005", "coco", 3]]));
});

test("quien ya tiene en su lista todo lo del enlace no necesita que se lo ofrezcan otra vez", () => {
  const offer = /** @type {NonNullable<ReturnType<typeof sharedListOffer>>} */ (sharedListOffer("p005.coco.4/p039.2", repository, LIMIT));
  // La misma lista, o una con más: ya está.
  assert.equal(alreadyInList(list([["p005", "coco", 4], ["p039", "unica", 2]]), offer.lines), true);
  assert.equal(alreadyInList(list([["p039", "unica", 2], ["p005", "coco", 6], ["p005", "menta", 1]]), offer.lines), true);
  // Falta una línea o unidades: sí hay algo que ofrecer.
  assert.equal(alreadyInList(list([["p005", "coco", 4]]), offer.lines), false);
  assert.equal(alreadyInList(list([["p005", "coco", 3], ["p039", "unica", 2]]), offer.lines), false);
  assert.equal(alreadyInList([], offer.lines), false);
});
