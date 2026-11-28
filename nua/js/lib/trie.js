// @ts-check

/**
 * @file Árbol de prefijos (trie) con pesos agregados por nodo.
 * Responsabilidad única: responder en O(longitud del prefijo) qué documentos
 * contienen alguna palabra que empieza por un prefijo, y con qué peso.
 *
 * Cada nodo guarda, además de sus hijos, el mapa documento → peso máximo de todas
 * las palabras de su subárbol. Así una búsqueda por prefijo no necesita recorrer
 * el subárbol: basta con bajar hasta el nodo y leer su mapa. Se paga con memoria
 * (cada documento aparece en cada nodo de cada palabra suya), que para un catálogo
 * de cientos o pocos miles de productos es despreciable.
 */

/**
 * @typedef {Object} TrieNode
 * @property {Map<string, TrieNode>} children  Carácter → nodo hijo.
 * @property {Map<string, number>} subtree     Documento → peso máximo en el subárbol.
 * @property {Map<string, number> | null} exact Documento → peso de la palabra que termina aquí.
 */

/** @returns {TrieNode} */
function createNode() {
  return { children: new Map(), subtree: new Map(), exact: null };
}

/**
 * Guarda en `map` el mayor entre el peso existente y el nuevo.
 * @param {Map<string, number>} map
 * @param {string} docId
 * @param {number} weight
 * @returns {void}
 */
function keepMax(map, docId, weight) {
  const current = map.get(docId);
  if (current === undefined || weight > current) {
    map.set(docId, weight);
  }
}

/** Mapa vacío compartido para respuestas sin resultados (no se modifica nunca). */
const EMPTY = /** @type {ReadonlyMap<string, number>} */ (new Map());

export class PrefixTrie {
  constructor() {
    /** @type {TrieNode} */
    this.root = createNode();
    /** Número de palabras distintas insertadas. */
    this.wordCount = 0;
  }

  /**
   * Inserta una palabra asociada a un documento con un peso.
   * @param {string} word    Debe venir ya normalizada.
   * @param {string} docId
   * @param {number} weight  Mayor = más relevante.
   * @returns {void}
   */
  insert(word, docId, weight) {
    let node = this.root;

    for (const char of word) {
      let child = node.children.get(char);
      if (child === undefined) {
        child = createNode();
        node.children.set(char, child);
      }
      node = child;
      keepMax(node.subtree, docId, weight);
    }

    if (node.exact === null) {
      node.exact = new Map();
      this.wordCount += 1;
    }
    keepMax(node.exact, docId, weight);
  }

  /**
   * Baja por el árbol siguiendo el prefijo.
   * @param {string} prefix
   * @returns {TrieNode | null}
   */
  findNode(prefix) {
    let node = this.root;

    for (const char of prefix) {
      const child = node.children.get(char);
      if (child === undefined) {
        return null;
      }
      node = child;
    }

    return node;
  }

  /**
   * Documentos con alguna palabra que empieza por `prefix`.
   * @param {string} prefix
   * @returns {ReadonlyMap<string, number>}
   */
  matchPrefix(prefix) {
    const node = this.findNode(prefix);
    if (node === null) {
      return EMPTY;
    }
    return node.subtree;
  }

  /**
   * Documentos que contienen exactamente la palabra `word`.
   * @param {string} word
   * @returns {ReadonlyMap<string, number>}
   */
  matchExact(word) {
    const node = this.findNode(word);
    if (node === null || node.exact === null) {
      return EMPTY;
    }
    return node.exact;
  }
}
