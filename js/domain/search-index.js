// @ts-check

/**
 * @file Índice de búsqueda del catálogo.
 * Responsabilidad única: puntuar productos frente a un texto libre.
 *
 * Construye un PrefixTrie con las palabras de cada campo del producto, ponderadas
 * por la importancia del campo. Una búsqueda de varias palabras exige que TODAS
 * aparezcan (intersección) y suma sus pesos. Las palabras se comparan por prefijo,
 * así que "acua" ya encuentra "acuarela" mientras se escribe.
 */

import { PrefixTrie } from "../lib/trie.js";
import { tokenize } from "../lib/text.js";

/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("../types.js").Category} Category */

/** Peso de cada campo: una coincidencia en el nombre vale más que en la descripción. */
const FIELD_WEIGHTS = Object.freeze({
  name: 6,
  brand: 4,
  category: 3,
  tags: 3,
  variants: 2,
  description: 1,
});

/** Bonificación cuando el token coincide con una palabra completa y no solo con su inicio. */
const EXACT_BONUS = 1.5;

/** Longitud mínima de prefijo al recortar una palabra sin resultados (tolerancia a erratas finales). */
const MIN_FALLBACK_PREFIX = 3;

/** Penalización de las coincidencias obtenidas recortando la palabra. */
const FALLBACK_PENALTY = 0.5;

export class SearchIndex {
  /**
   * @param {readonly Product[]} products
   * @param {ReadonlyMap<string, Category>} categoriesById
   */
  constructor(products, categoriesById) {
    /** @private */
    this.trie = new PrefixTrie();

    for (const product of products) {
      this.indexProduct(product, categoriesById);
    }
  }

  /**
   * @private
   * @param {Product} product
   * @param {ReadonlyMap<string, Category>} categoriesById
   * @returns {void}
   */
  indexProduct(product, categoriesById) {
    // Se indexa la subcategoría y su departamento: "moda" encuentra los vestidos.
    const category = categoriesById.get(product.category);
    const parentName = category?.parent === undefined ? "" : categoriesById.get(category.parent)?.name ?? "";
    const categoryName = `${category?.name ?? product.category} ${parentName}`;
    const variantLabels = product.variants.map((variant) => variant.label).join(" ");

    this.indexField(product.id, product.name, FIELD_WEIGHTS.name);
    this.indexField(product.id, product.brand, FIELD_WEIGHTS.brand);
    this.indexField(product.id, categoryName, FIELD_WEIGHTS.category);
    this.indexField(product.id, product.tags.join(" "), FIELD_WEIGHTS.tags);
    this.indexField(product.id, variantLabels, FIELD_WEIGHTS.variants);
    this.indexField(product.id, product.description, FIELD_WEIGHTS.description);
  }

  /**
   * @private
   * @param {string} docId
   * @param {string} text
   * @param {number} weight
   * @returns {void}
   */
  indexField(docId, text, weight) {
    for (const token of tokenize(text)) {
      this.trie.insert(token, docId, weight);
    }
  }

  /**
   * Puntúa los productos que coinciden con todas las palabras de `text`.
   * @param {string} text
   * @returns {Map<string, number> | null}
   *   id → puntuación; null si el texto no tiene palabras útiles (no hay que filtrar).
   */
  search(text) {
    const tokens = tokenize(text);

    if (tokens.length === 0) {
      return null;
    }

    /** @type {Map<string, number> | null} */
    let accumulated = null;

    for (const token of tokens) {
      const tokenScores = this.scoreToken(token);
      accumulated = accumulated === null ? tokenScores : intersectAndSum(accumulated, tokenScores);

      // Si ya no queda nada, las siguientes palabras no pueden añadir resultados.
      if (accumulated.size === 0) {
        break;
      }
    }

    return accumulated ?? new Map();
  }

  /**
   * Puntuación de cada documento para una sola palabra.
   * @private
   * @param {string} token
   * @returns {Map<string, number>}
   */
  scoreToken(token) {
    const prefixMatches = this.trie.matchPrefix(token);

    if (prefixMatches.size > 0) {
      const exactMatches = this.trie.matchExact(token);
      /** @type {Map<string, number>} */
      const scores = new Map();

      for (const [docId, weight] of prefixMatches) {
        const isExact = exactMatches.has(docId);
        scores.set(docId, isExact ? weight * EXACT_BONUS : weight);
      }
      return scores;
    }

    return this.scoreWithShorterPrefix(token);
  }

  /**
   * Sin resultados: recorta letras del final hasta encontrar algo.
   * "cuadernoz" → "cuaderno". Penaliza estas coincidencias.
   * @private
   * @param {string} token
   * @returns {Map<string, number>}
   */
  scoreWithShorterPrefix(token) {
    /** @type {Map<string, number>} */
    const scores = new Map();

    for (let length = token.length - 1; length >= MIN_FALLBACK_PREFIX; length -= 1) {
      const matches = this.trie.matchPrefix(token.slice(0, length));
      if (matches.size === 0) {
        continue;
      }
      for (const [docId, weight] of matches) {
        scores.set(docId, weight * FALLBACK_PENALTY);
      }
      break;
    }

    return scores;
  }
}

/**
 * Conserva solo las claves presentes en ambos mapas y suma sus valores.
 * Recorre el mapa más pequeño para que el coste sea O(min(|a|, |b|)).
 * @param {Map<string, number>} a
 * @param {Map<string, number>} b
 * @returns {Map<string, number>}
 */
function intersectAndSum(a, b) {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];

  /** @type {Map<string, number>} */
  const result = new Map();

  for (const [key, value] of small) {
    const other = large.get(key);
    if (other !== undefined) {
      result.set(key, value + other);
    }
  }

  return result;
}
