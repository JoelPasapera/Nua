// @ts-check

/**
 * @file A qué producto va cada foto de un lote.
 * Responsabilidad única: emparejar archivos de fotos con productos a partir
 * del nombre del archivo, y calcular cómo queda el catálogo con las fotos
 * nuevas. Funciones puras, sin DOM: se prueban en Node.
 *
 * Un archivo se reconoce, de más a menos seguro, por:
 *   1. el código del producto ("p039.jpg", "p039-2.jpg", "p039 frente.jpg");
 *   2. su enlace ("shampoo-anticaspa-375-ml.jpg");
 *   3. su nombre ("Shampoo anticaspa 375 ml.jpg");
 *   4. un nombre parecido ("shampoo anticaspa.jpg"), si no hay otro producto
 *      que se le parezca tanto.
 * Si no está claro, el archivo queda sin producto: es mejor preguntar que
 * poner la foto donde no es.
 */

import { isSamplePhoto } from "../../domain/sample-catalog.js";
import { rootOf, wordsOf } from "../../lib/word-roots.js";
import { slugify } from "../slug.js";

/** @typedef {import("../../types.js").Product} Product */

/**
 * Por qué se asignó la foto a ese producto.
 * @typedef {"code" | "link" | "name" | "similar"} MatchReason
 */

/**
 * @typedef {Object} PhotoMatch
 * @property {string | null} productId  Producto al que va la foto; null si no se pudo saber.
 * @property {MatchReason | null} reason
 * @property {number} order  Número que trae el nombre para ordenar las fotos de un mismo producto ("p039-2" → 2); 0 si no trae.
 */

/** Código de producto: "p039". */
const PRODUCT_CODE = /^p\d{3,}$/;

/** Número de orden al final del nombre: "jabon-2", "jabon_2", "jabon 2", "jabon (2)". Una o dos cifras. */
const TRAILING_ORDER = /^(.*?)(?:[\s_-]+(\d{1,2})|\s*\((\d{1,2})\))$/;

/** Palabras que ponen las cámaras y los teléfonos, o que describen la toma y no el producto. */
const NOISE_WORDS = new Set(["img", "image", "imagen", "foto", "fotos", "photo", "dsc", "dscn", "pxl", "whatsapp", "screenshot", "captura", "copia", "copy", "final", "editada", "frente", "atras", "lado", "detalle", "principal", "jpg", "jpeg", "png", "webp"]);

/** Palabras vacías que no ayudan a distinguir un producto de otro. */
const FILLER_WORDS = new Set(["de", "del", "la", "las", "el", "los", "en", "con", "para", "por", "y", "x", "al", "at"]);

/** Con más cifras seguidas no es un tamaño: es una fecha, una hora o el contador de la cámara. */
const MAX_SIZE_DIGITS = 4;

/** Parte de las palabras del archivo que deben estar en el nombre del producto para darlo por parecido. */
const MIN_SHARE = 0.6;

/** Ventaja que el mejor candidato debe sacarle al segundo; con menos, hay empate y no se elige. */
const MIN_LEAD = 0.1;

/**
 * Nombre de un archivo sin su extensión.
 * @param {string} fileName
 * @returns {string}
 */
function withoutExtension(fileName) {
  return fileName.replace(/\.[a-z0-9]{2,5}$/i, "");
}

/**
 * Separa el número de orden del final del nombre.
 * @param {string} base  Nombre sin extensión.
 * @returns {{ stem: string, order: number }}  `order` 0 si el nombre no acaba en un número de orden.
 */
function splitOrder(base) {
  const match = TRAILING_ORDER.exec(base.trim());
  if (match === null || match[1].trim() === "") {
    return { stem: base.trim(), order: 0 };
  }
  return { stem: match[1].trim(), order: Number(match[2] ?? match[3]) };
}

/**
 * Palabras que sirven para reconocer un producto: raíces de las palabras y
 * cifras de tamaño ("375"), sin ruido de cámara ni palabras vacías.
 * @param {string} text
 * @returns {Set<string>}
 */
function matchWords(text) {
  /** @type {Set<string>} */
  const words = new Set();
  for (const word of wordsOf(text)) {
    if (NOISE_WORDS.has(word) || FILLER_WORDS.has(word)) {
      continue;
    }
    const onlyDigits = /^\d+$/.test(word);
    if (onlyDigits && word.length > MAX_SIZE_DIGITS) {
      continue;
    }
    // Una letra suelta ("h", "s") no distingue nada; una cifra suelta sí puede ser un tamaño.
    if (!onlyDigits && word.length < 2) {
      continue;
    }
    words.add(onlyDigits ? word : rootOf(word));
  }
  return words;
}

/**
 * Lo que se sabe de los productos para reconocerlos por un nombre de archivo.
 * @typedef {Object} ProductIndex
 * @property {Set<string>} ids
 * @property {Map<string, string[]>} bySlug   enlace → ids.
 * @property {Map<string, string[]>} byName   nombre hecho enlace → ids (dos productos pueden llamarse igual).
 * @property {Array<{ id: string, words: Set<string> }>} words  Palabras del nombre y la marca de cada producto.
 */

/**
 * @param {readonly Product[]} products
 * @returns {ProductIndex}
 */
function indexProducts(products) {
  /** @type {Map<string, string[]>} */
  const bySlug = new Map();
  /** @type {Map<string, string[]>} */
  const byName = new Map();
  /**
   * @param {Map<string, string[]>} map
   * @param {string} key
   * @param {string} id
   */
  const add = (map, key, id) => {
    const ids = map.get(key);
    if (ids === undefined) {
      map.set(key, [id]);
    } else {
      ids.push(id);
    }
  };

  for (const product of products) {
    if (product.slug !== "") {
      add(bySlug, product.slug, product.id);
    }
    if (product.name.trim() !== "") {
      add(byName, slugify(product.name), product.id);
    }
  }
  return {
    ids: new Set(products.map((product) => product.id)),
    bySlug,
    byName,
    words: products.map((product) => ({ id: product.id, words: matchWords(`${product.name} ${product.brand}`) })),
  };
}

/**
 * El único producto de una lista, o null si no hay ninguno o hay varios.
 * @param {readonly string[] | undefined} ids
 * @returns {string | null}
 */
function onlyOne(ids) {
  return ids !== undefined && ids.length === 1 ? ids[0] : null;
}

/**
 * Producto cuyo nombre se parece al del archivo, si destaca sobre los demás.
 * @param {string} base
 * @param {ProductIndex} index
 * @returns {string | null}
 */
function mostSimilar(base, index) {
  const fileWords = matchWords(base);
  if (fileWords.size === 0) {
    return null;
  }

  /** @type {{ id: string, score: number } | null} */
  let best = null;
  let second = 0;
  for (const { id, words } of index.words) {
    let shared = 0;
    // Solo una cifra en común ("375") no dice qué producto es.
    let sharedWords = 0;
    for (const word of fileWords) {
      if (words.has(word)) {
        shared += 1;
        if (!/^\d+$/.test(word)) {
          sharedWords += 1;
        }
      }
    }
    if (sharedWords === 0 || shared / fileWords.size < MIN_SHARE) {
      continue;
    }
    // Cuánto del archivo está en el producto y, para desempatar, cuánto del producto está en el archivo.
    const score = (shared / fileWords.size) * 0.6 + (shared / words.size) * 0.4;
    if (best === null || score > best.score) {
      second = best === null ? second : best.score;
      best = { id, score };
    } else if (score > second) {
      second = score;
    }
  }
  if (best === null || best.score - second < MIN_LEAD) {
    return null;
  }
  return best.id;
}

/**
 * Decide a qué producto va un archivo.
 * @param {string} fileName
 * @param {ProductIndex} index
 * @returns {PhotoMatch}
 */
function matchOne(fileName, index) {
  const base = withoutExtension(fileName);
  const { stem, order } = splitOrder(base);

  // 1. El código del producto, en cualquier parte del nombre (si solo hay uno).
  const codes = wordsOf(base).filter((word) => PRODUCT_CODE.test(word) && index.ids.has(word));
  if (new Set(codes).size === 1) {
    // "p039b" no se entiende como código; "p039-2" y "p039 (2)" traen el orden al final.
    return { productId: codes[0], reason: "code", order };
  }

  // 2 y 3. El enlace o el nombre, tal cual o sin el número de orden del final.
  // Primero entero: en "jabon-de-avena-90" el 90 es el tamaño, no el orden.
  for (const [candidate, candidateOrder] of /** @type {Array<[string, number]>} */ ([[base, 0], [stem, order]])) {
    const asSlug = slugify(candidate);
    const byLink = onlyOne(index.bySlug.get(asSlug));
    if (byLink !== null) {
      return { productId: byLink, reason: "link", order: candidateOrder };
    }
    const byName = onlyOne(index.byName.get(asSlug));
    if (byName !== null) {
      return { productId: byName, reason: "name", order: candidateOrder };
    }
  }

  // 4. Un nombre parecido.
  const similar = mostSimilar(base, index) ?? (order === 0 ? null : mostSimilar(stem, index));
  if (similar !== null) {
    return { productId: similar, reason: "similar", order };
  }
  return { productId: null, reason: null, order };
}

/**
 * Empareja cada archivo con su producto.
 * @param {readonly string[]} fileNames
 * @param {readonly Product[]} products
 * @returns {PhotoMatch[]}  Uno por archivo, en el mismo orden.
 */
export function matchPhotos(fileNames, products) {
  const index = indexProducts(products);
  return fileNames.map((fileName) => matchOne(fileName, index));
}

/**
 * Ordena las fotos de un mismo producto: primero por el número que traiga el
 * nombre y, a igualdad, por el nombre del archivo ("foto2" antes que "foto10").
 * @param {{ fileName: string, order: number }} first
 * @param {{ fileName: string, order: number }} second
 * @returns {number}
 */
export function comparePhotoOrder(first, second) {
  if (first.order !== second.order) {
    return first.order - second.order;
  }
  return first.fileName.localeCompare(second.fileName, "es", { numeric: true, sensitivity: "base" });
}

/**
 * Catálogo con las fotos nuevas puestas en sus productos.
 *
 * Las fotos de ejemplo se quitan siempre del producto que recibe fotos propias:
 * no tiene sentido que queden mezcladas. Las demás se conservan delante de las
 * nuevas, salvo que se pida reemplazarlas.
 * @param {readonly Product[]} products
 * @param {ReadonlyMap<string, readonly string[]>} newPhotos  id del producto → rutas de sus fotos nuevas, en orden.
 * @param {boolean} replace  true para quitar las fotos que el producto ya tenía.
 * @returns {Product[]}  Lista nueva; la original no se toca.
 */
export function withNewPhotos(products, newPhotos, replace) {
  return products.map((product) => {
    const added = newPhotos.get(product.id);
    if (added === undefined || added.length === 0) {
      return product;
    }
    const kept = replace ? [] : product.images.filter((path) => !isSamplePhoto(path));
    const images = [...kept, ...added];
    // Una variante no puede quedarse apuntando a una foto que ya no está.
    const variants = product.variants.map((variant) => {
      if (variant.image === undefined || images.includes(variant.image)) {
        return variant;
      }
      const { image: _removed, ...rest } = variant;
      return rest;
    });
    return { ...product, images, variants };
  });
}
