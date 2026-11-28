// @ts-check

/**
 * @file Codificación de la consulta del catálogo en la URL.
 * Responsabilidad única: convertir CatalogQuery ↔ URLSearchParams, de forma que
 * cualquier búsqueda se pueda compartir o guardar como enlace.
 *
 * Solo se escriben los valores distintos de los predeterminados, para que las
 * URL queden cortas. Los valores de la URL se validan: un enlace manipulado
 * nunca produce un estado inválido.
 */

import { DEFAULT_QUERY, isSortKey } from "./catalog-query.js";

/** @typedef {import("../types.js").CatalogQuery} CatalogQuery */

/** Nombres de parámetro en español, legibles en la barra de direcciones. */
const PARAM = Object.freeze({
  text: "q",
  category: "cat",
  brands: "marca",
  priceMin: "min",
  priceMax: "max",
  minRating: "val",
  inStock: "stock",
  onSale: "oferta",
  favoritesOnly: "fav",
  sort: "orden",
  page: "p",
});

/**
 * @param {CatalogQuery} query
 * @returns {URLSearchParams}
 */
export function queryToParams(query) {
  const params = new URLSearchParams();

  if (query.text.trim() !== "") params.set(PARAM.text, query.text.trim());
  if (query.category !== "") params.set(PARAM.category, query.category);
  if (query.brands.length > 0) params.set(PARAM.brands, query.brands.join(","));
  // En la URL los precios van en soles: es lo que una persona entiende.
  if (query.priceMin !== null) params.set(PARAM.priceMin, String(query.priceMin / 100));
  if (query.priceMax !== null) params.set(PARAM.priceMax, String(query.priceMax / 100));
  if (query.minRating > 0) params.set(PARAM.minRating, String(query.minRating));
  if (query.inStock) params.set(PARAM.inStock, "1");
  if (query.onSale) params.set(PARAM.onSale, "1");
  if (query.favoritesOnly) params.set(PARAM.favoritesOnly, "1");
  if (query.sort !== DEFAULT_QUERY.sort) params.set(PARAM.sort, query.sort);
  if (query.page > 1) params.set(PARAM.page, String(query.page));

  return params;
}

/**
 * Restricciones conocidas para validar los valores de la URL.
 * @typedef {Object} CodecLimits
 * @property {ReadonlySet<string>} categoryIds
 * @property {ReadonlySet<string>} brands
 */

/**
 * @param {URLSearchParams} params
 * @param {CodecLimits} limits
 * @returns {CatalogQuery}
 */
export function paramsToQuery(params, limits) {
  const sort = params.get(PARAM.sort) ?? "";
  const category = params.get(PARAM.category) ?? "";
  const brands = (params.get(PARAM.brands) ?? "")
    .split(",")
    .filter((brand) => limits.brands.has(brand));

  return {
    text: (params.get(PARAM.text) ?? "").slice(0, 80),
    category: limits.categoryIds.has(category) ? category : "",
    brands,
    priceMin: readSolesAsCents(params.get(PARAM.priceMin)),
    priceMax: readSolesAsCents(params.get(PARAM.priceMax)),
    minRating: clampInteger(params.get(PARAM.minRating), 0, 5, 0),
    inStock: params.get(PARAM.inStock) === "1",
    onSale: params.get(PARAM.onSale) === "1",
    favoritesOnly: params.get(PARAM.favoritesOnly) === "1",
    sort: isSortKey(sort) ? sort : DEFAULT_QUERY.sort,
    page: clampInteger(params.get(PARAM.page), 1, 999, 1),
  };
}

/**
 * @param {string | null} raw
 * @returns {number | null}
 */
function readSolesAsCents(raw) {
  if (raw === null || raw.trim() === "") {
    return null;
  }
  const soles = Number(raw);
  if (!Number.isFinite(soles) || soles < 0) {
    return null;
  }
  return Math.round(soles * 100);
}

/**
 * @param {string | null} raw
 * @param {number} min
 * @param {number} max
 * @param {number} fallback
 * @returns {number}
 */
function clampInteger(raw, min, max, fallback) {
  const value = Number.parseInt(raw ?? "", 10);
  if (Number.isNaN(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}
