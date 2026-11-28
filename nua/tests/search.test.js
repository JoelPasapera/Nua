/**
 * @file Pruebas del árbol de prefijos, la normalización y el índice de búsqueda.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { PrefixTrie } from "../js/lib/trie.js";
import { normalizeText, tokenize } from "../js/lib/text.js";
import { SearchIndex } from "../js/domain/search-index.js";
import { CATEGORIES, PRODUCTS } from "./fixtures.js";

const categoriesById = new Map(CATEGORIES.map((category) => [category.id, category]));

test("normalizeText quita tildes y pasa a minúsculas", () => {
  assert.equal(normalizeText("Sartén ÑANDÚ"), "sarten nandu");
});

test("tokenize descarta palabras vacías y repetidas", () => {
  assert.deepEqual(tokenize("Olla de acero y olla"), ["olla", "acero"]);
});

test("PrefixTrie encuentra por prefijo y guarda el peso máximo", () => {
  const trie = new PrefixTrie();
  trie.insert("sarten", "a", 2);
  trie.insert("sarten", "a", 5);
  trie.insert("sal", "b", 1);

  assert.deepEqual([...trie.matchPrefix("sa").keys()].sort(), ["a", "b"]);
  assert.equal(trie.matchPrefix("sar").get("a"), 5);
  assert.equal(trie.matchExact("sarten").size, 1);
  assert.equal(trie.matchExact("sart").size, 0);
  assert.equal(trie.matchPrefix("x").size, 0);
  assert.equal(trie.wordCount, 2);
});

test("SearchIndex: sin palabras útiles devuelve null (no filtra)", () => {
  const index = new SearchIndex(PRODUCTS, categoriesById);
  assert.equal(index.search("  de la  "), null);
});

test("SearchIndex: varias palabras exigen que aparezcan todas", () => {
  const index = new SearchIndex(PRODUCTS, categoriesById);
  const results = index.search("olla acero");
  assert.ok(results !== null);
  assert.deepEqual([...results.keys()], ["olla"]);
});

test("SearchIndex: busca por prefijo, sin tildes y por departamento", () => {
  const index = new SearchIndex(PRODUCTS, categoriesById);
  assert.ok(index.search("sart")?.has("sarten"));
  assert.ok(index.search("SARTÉN")?.has("sarten"));
  // "hogar" es el departamento de cocina y electrohogar.
  const hogar = index.search("hogar");
  assert.ok(hogar?.has("olla") && hogar.has("licuadora"));
  assert.ok(!hogar?.has("labial"));
});

test("SearchIndex: tolera una errata al final de la palabra", () => {
  const index = new SearchIndex(PRODUCTS, categoriesById);
  assert.ok(index.search("licuadoraz")?.has("licuadora"));
});

test("SearchIndex: el nombre pesa más que la descripción", () => {
  const index = new SearchIndex(PRODUCTS, categoriesById);
  const scores = index.search("inducción");
  assert.ok(scores !== null);
  // Ambos tienen la etiqueta; ninguno en el nombre: misma puntuación.
  assert.equal(scores.get("sarten"), scores.get("olla"));
  const byName = index.search("licuadora");
  const byDescription = index.search("descripcion");
  assert.ok((byName?.get("licuadora") ?? 0) > (byDescription?.get("licuadora") ?? 0));
});
