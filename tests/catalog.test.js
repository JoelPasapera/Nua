/**
 * @file Pruebas del repositorio (árbol de categorías), la consulta del catálogo
 * y la codificación en la URL.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createCatalogRepository } from "../js/domain/catalog-repository.js";
import { SearchIndex } from "../js/domain/search-index.js";
import { DEFAULT_QUERY, countActiveFilters, runQuery } from "../js/domain/catalog-query.js";
import { paramsToQuery, queryToParams } from "../js/domain/query-codec.js";
import { CATEGORIES, PRODUCTS } from "./fixtures.js";

const repository = createCatalogRepository(PRODUCTS, CATEGORIES);
const searchIndex = new SearchIndex(repository.products, repository.categoriesById);

/**
 * @param {Partial<import("../js/types.js").CatalogQuery>} overrides
 * @param {string[]} [favorites]
 */
function query(overrides, favorites = []) {
  return runQuery({ ...DEFAULT_QUERY, ...overrides }, { repository, searchIndex, favorites: new Set(favorites) });
}

/* ---------------------------- Repositorio ---------------------------- */

test("el repositorio arma el árbol de departamentos", () => {
  assert.deepEqual(repository.departments.map((category) => category.id), ["hogar", "moda", "belleza"]);
  assert.deepEqual(repository.childrenOf.get("hogar")?.map((category) => category.id), ["cocina", "electro"]);
  assert.equal(repository.departmentOf("cocina"), "hogar");
  assert.equal(repository.departmentOf("belleza"), "belleza");
  assert.equal(repository.departmentOf("no-existe"), null);
  assert.deepEqual(repository.categoryPath("mujer"), ["Moda", "Mujer"]);
});

test("matchesCategory acepta la subcategoría y su departamento", () => {
  const sarten = repository.byId.get("sarten");
  assert.ok(sarten !== undefined);
  assert.ok(repository.matchesCategory(sarten, "cocina"));
  assert.ok(repository.matchesCategory(sarten, "hogar"));
  assert.ok(!repository.matchesCategory(sarten, "moda"));
});

test("variantOf devuelve la primera variante si la pedida no existe", () => {
  const vestido = repository.byId.get("vestido");
  assert.ok(vestido !== undefined);
  assert.equal(repository.variantOf(vestido, "m").label, "M");
  assert.equal(repository.variantOf(vestido, "xxl").label, "S");
});

test("related prioriza la misma subcategoría", () => {
  const sarten = repository.byId.get("sarten");
  assert.ok(sarten !== undefined);
  assert.equal(repository.related(sarten, 1)[0].id, "olla");
});

/* ---------------------------- Consulta ---------------------------- */

test("filtrar por departamento incluye sus subcategorías", () => {
  const result = query({ category: "hogar" });
  assert.equal(result.total, 4);
});

test("los conteos de categoría suman en la subcategoría y en el departamento", () => {
  const result = query({ category: "belleza" });
  // El conteo ignora el propio filtro de categoría.
  assert.equal(result.categoryCounts.get("hogar"), 4);
  assert.equal(result.categoryCounts.get("cocina"), 2);
  assert.equal(result.categoryCounts.get("moda"), 1);
});

test("los filtros se combinan (stock, rebaja, precio, marca, favoritos)", () => {
  assert.equal(query({ inStock: true }).total, 5);
  assert.deepEqual(query({ onSale: true }).items.map((product) => product.id), ["sarten"]);
  assert.equal(query({ priceMin: 10000, priceMax: 20000 }).total, 3);
  assert.equal(query({ brands: ["Hogara"] }).total, 2);
  assert.deepEqual(query({ favoritesOnly: true }, ["labial"]).items.map((product) => product.id), ["labial"]);
});

test("ordenar por precio ascendente", () => {
  const prices = query({ sort: "price-asc" }).items.map((product) => product.price);
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
});

test("el escaparate alterna departamentos y deja lo agotado al final", () => {
  const ids = query({}).items.map((product) => product.id);
  const departments = ids.slice(0, 3).map((id) => repository.departmentOf(repository.byId.get(id)?.category ?? ""));
  assert.deepEqual(departments, ["hogar", "moda", "belleza"]);
  assert.equal(ids[ids.length - 1], "microondas");
});

test("la página se ajusta al rango válido", () => {
  const result = query({ page: 99 });
  assert.equal(result.page, 1);
  assert.equal(result.pageCount, 1);
});

test("countActiveFilters cuenta cada filtro (no el texto ni el orden)", () => {
  assert.equal(countActiveFilters({ ...DEFAULT_QUERY, text: "x", sort: "name" }), 0);
  assert.equal(countActiveFilters({ ...DEFAULT_QUERY, category: "moda", brands: ["A", "B"], onSale: true }), 4);
});

/* ---------------------------- URL ---------------------------- */

const limits = { categoryIds: new Set(CATEGORIES.map((category) => category.id)), brands: new Set(repository.brands) };

test("la consulta sobrevive al viaje de ida y vuelta por la URL", () => {
  const original = { ...DEFAULT_QUERY, text: "olla", category: "cocina", brands: ["Hogara"], priceMin: 1050, onSale: true, sort: /** @type {const} */ ("price-desc"), page: 2 };
  const params = queryToParams(original);
  assert.equal(params.get("min"), "10.5");
  assert.deepEqual(paramsToQuery(params, limits), original);
});

test("una URL manipulada nunca produce un estado inválido", () => {
  const parsed = paramsToQuery(new URLSearchParams("cat=inventada&marca=Falsa,Hogara&val=99&p=-3&orden=raro&min=abc"), limits);
  assert.equal(parsed.category, "");
  assert.deepEqual(parsed.brands, ["Hogara"]);
  assert.equal(parsed.minRating, 5);
  assert.equal(parsed.page, 1);
  assert.equal(parsed.sort, "relevance");
  assert.equal(parsed.priceMin, null);
});

test("el catálogo acepta productos sin descripción (el panel lo permite)", async () => {
  const { parseCatalog } = await import("../js/data/catalog-loader.js");
  const catalog = parseCatalog({
    categories: [{ id: "jabones", name: "Jabones" }],
    products: [{
      id: "p001", slug: "jabon", name: "Jabón", brand: "Núa", category: "jabones",
      price: 1450, stock: 3, rating: 0, reviews: 0, createdAt: "2026-11-29",
      description: "", images: ["assets/productos/jabon/a.webp"], tags: [],
    }],
  });
  assert.equal(catalog.products.length, 1);
  assert.equal(catalog.products[0].description, "");
});
