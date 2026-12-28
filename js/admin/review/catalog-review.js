// @ts-check

/**
 * @file Revisión del catálogo antes de publicar.
 * Responsabilidad única: señalar lo que no impide publicar pero conviene
 * arreglar: productos de ejemplo, datos de la tienda sin completar, productos
 * en una categoría que no parece la suya, nombres que no dicen qué es el
 * producto, nombres repetidos, enlaces que ya no corresponden al nombre y
 * descripciones vacías.
 *
 * Lo que sí impide publicar (sin nombre, sin precio, sin foto…) lo decide
 * catalog-serializer.js. Funciones puras, sin DOM: se prueban en Node.
 */

import { normalizeText } from "../../lib/text.js";
import { describingWords, rootsOf, wordsOf } from "../../lib/word-roots.js";
import { DEFAULT_SETTINGS, missingLegalData } from "../../data/store-settings.js";
import { sampleProductIds } from "../../domain/sample-catalog.js";
import { slugify } from "../slug.js";

/** @typedef {import("../../types.js").Product} Product */
/** @typedef {import("../../types.js").Category} Category */
/** @typedef {import("../../data/store-settings.js").StoreSettings} StoreSettings */

/**
 * Tipos de aviso, en el orden en que se muestran: primero lo que afecta a toda
 * la tienda y después lo de cada producto, de más a menos grave.
 * @typedef {"samples" | "store-data" | "category" | "name" | "duplicate" | "link" | "description"} ReviewKind
 */

/**
 * Un aviso de la revisión.
 * @typedef {Object} ReviewNote
 * @property {ReviewKind} kind
 * @property {string | null} productId   null si el aviso es de toda la tienda.
 * @property {string} productName        "" si el aviso es de toda la tienda.
 * @property {string} message            Qué pasa, en una frase corta.
 * @property {string} [hint]             Cómo se arregla; se muestra al abrir el producto, no en la lista de avisos.
 * @property {string} signature          Identifica este aviso concreto: uno que ya se vio no vuelve a interrumpir al publicar.
 * @property {string} [suggestedCategory]  Solo en "category": id de la categoría que parece la correcta.
 */

/**
 * Los avisos de un mismo tipo, con su título.
 * @typedef {Object} ReviewGroup
 * @property {ReviewKind} kind
 * @property {string} title
 * @property {string} why    Por qué conviene arreglarlo.
 * @property {ReviewNote[]} notes
 */

/** Título y motivo de cada tipo de aviso, en el orden en que se muestran. */
/** @type {ReadonlyArray<{ kind: ReviewKind, title: string, why: string }>} */
const GROUPS = Object.freeze([
  { kind: "samples", title: "Productos de ejemplo", why: "Tus clientes los ven como si los vendieras. Puedes eliminarlos, u ocultarlos si aún quieres tenerlos de modelo." },
  { kind: "store-data", title: "Datos de la tienda", why: "Sin ellos, la tienda no puede decir quién vende ni cómo se compra." },
  { kind: "category", title: "Categoría que no parece la suya", why: "Quien busque por categoría no lo va a encontrar." },
  { kind: "name", title: "Nombre que no dice qué es", why: "El nombre es lo primero que se lee en la tienda y lo que busca Google: conviene que diga qué producto es y su tamaño." },
  { kind: "duplicate", title: "Nombres repetidos", why: "Dos productos que se llaman igual no se distinguen en la tienda." },
  { kind: "link", title: "Enlace que no corresponde al nombre", why: "El enlace se ve al compartir el producto y también lo lee Google. Se cambia desde el producto, debajo del nombre." },
  { kind: "description", title: "Sin descripción", why: "La descripción resuelve las dudas antes de que te escriban." },
]);

/** Con menos datos que estos (palabras que describen, o cifras de tamaño o cantidad), el nombre no dice qué es el producto. */
const MIN_NAME_FACTS = 2;

/** Una descripción con menos caracteres no describe nada. */
const MIN_DESCRIPTION_LENGTH = 20;

/** Un enlace que ocupa menos de esta parte de lo que daría el nombre se quedó a medias ("h" para «H y S Shampoo»). */
const MIN_LINK_COVERAGE = 0.4;

/**
 * ¿Tienen los dos conjuntos algún elemento en común?
 * @param {ReadonlySet<string>} first
 * @param {ReadonlySet<string>} second
 * @returns {boolean}
 */
function overlap(first, second) {
  for (const item of first) {
    if (second.has(item)) {
      return true;
    }
  }
  return false;
}

/**
 * Nombre con el que se menciona un producto en un aviso.
 * @param {Product} product
 * @returns {string}
 */
function displayName(product) {
  return product.name.trim() === "" ? "(sin nombre)" : product.name.trim();
}

/* ------------------------------ Toda la tienda ------------------------------ */

/**
 * Aviso de los productos de ejemplo que siguen a la vista.
 * @param {readonly Product[]} products  Los que la tienda muestra (sin los ocultos).
 * @returns {ReviewNote[]}
 */
function sampleNotes(products) {
  const count = sampleProductIds(products).length;
  if (count === 0) {
    return [];
  }
  const message = count === 1
    ? "Queda 1 producto de ejemplo a la vista en la tienda."
    : `Quedan ${count} productos de ejemplo a la vista en la tienda.`;
  // La firma no lleva la cantidad: quitar unos cuantos no debe volver a interrumpir.
  return [{ kind: "samples", productId: null, productName: "", message, signature: "samples" }];
}

/**
 * Une una lista en una frase: "a, b y c".
 * @param {readonly string[]} items
 * @returns {string}
 */
function sentenceList(items) {
  if (items.length <= 1) {
    return items.join("");
  }
  return `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;
}

/**
 * Avisos de los datos de la tienda que faltan.
 * @param {StoreSettings} settings
 * @param {boolean} sellsOwnProducts  true si la tienda ya muestra algún producto que no es de ejemplo.
 * @returns {ReviewNote[]}
 */
function storeDataNotes(settings, sellsOwnProducts) {
  /** @type {ReviewNote[]} */
  const notes = [];

  const missing = missingLegalData(settings.legal);
  if (missing.length > 0) {
    notes.push({
      kind: "store-data",
      productId: null,
      productName: "",
      message: `Faltan datos del negocio (${sentenceList(missing)}): aparecen en el Libro de Reclamaciones y en la política de privacidad.`,
      signature: `store-data:legal:${missing.join("|")}`,
    });
  }

  const purchase = settings.purchase;
  const saysHowToBuy = [purchase.area, purchase.shipping, purchase.pickup, purchase.hours, purchase.payment].some((text) => text.trim() !== "");
  if (!saysHowToBuy) {
    notes.push({
      kind: "store-data",
      productId: null,
      productName: "",
      message: "No has contado cómo se compra: a dónde entregas, cuánto tarda y cuesta el envío, tu horario y cómo se paga.",
      signature: "store-data:purchase",
    });
  }

  // La portada de fábrica presenta el catálogo de ejemplo. Con productos propios a la vista,
  // conviene que diga lo que la tienda vende de verdad.
  const factory = DEFAULT_SETTINGS.home;
  const homeUntouched = settings.home.heading === factory.heading && settings.home.lead === factory.lead;
  if (sellsOwnProducts && homeUntouched) {
    notes.push({
      kind: "store-data",
      productId: null,
      productName: "",
      message: "La portada sigue presentando la tienda con el texto de ejemplo («Jabones artesanales, shampoo sin sulfatos…»). Cámbialo por lo que vendes: «Datos de la tienda», sección «Portada».",
      signature: "store-data:home",
    });
  }
  return notes;
}

/* ------------------------------ Cada producto ------------------------------ */

/**
 * Lo que se sabe de las categorías para juzgar si un producto está en la suya.
 * @typedef {Object} CategoryIndex
 * @property {Map<string, Category>} byId
 * @property {Map<string, Set<string>>} ownStems     id → raíces del nombre de la categoría.
 * @property {Map<string, Set<string>>} familyStems  id → raíces de su nombre y del de su categoría principal.
 * @property {Category[]} leaves                     Categorías que pueden tener productos (las que no tienen subcategorías).
 */

/**
 * @param {readonly Category[]} categories
 * @returns {CategoryIndex}
 */
function indexCategories(categories) {
  /** @type {Map<string, Category>} */
  const byId = new Map(categories.map((category) => [category.id, category]));
  const parents = new Set(categories.map((category) => category.parent).filter((parent) => parent !== undefined));

  /** @type {Map<string, Set<string>>} */
  const ownStems = new Map();
  /** @type {Map<string, Set<string>>} */
  const familyStems = new Map();
  for (const category of categories) {
    const own = rootsOf(category.name);
    ownStems.set(category.id, own);
    const parent = category.parent === undefined ? undefined : byId.get(category.parent);
    familyStems.set(category.id, parent === undefined ? own : new Set([...own, ...rootsOf(parent.name)]));
  }

  return { byId, ownStems, familyStems, leaves: categories.filter((category) => !parents.has(category.id)) };
}

/**
 * ¿Parece el producto de otra categoría?
 *
 * Solo avisa cuando la señal es clara: el nombre no tiene nada que ver con su
 * categoría (ni con los otros productos que hay en ella) y, en cambio, nombra
 * exactamente a otra. Ante la duda, calla: un aviso equivocado enseña a
 * ignorarlos todos.
 * @param {Product} product
 * @param {CategoryIndex} index
 * @param {ReadonlyMap<string, ReadonlySet<string>>} nameStems  id del producto → raíces de su nombre.
 * @param {readonly Product[]} products
 * @returns {ReviewNote | null}
 */
function categoryNote(product, index, nameStems, products) {
  const category = index.byId.get(product.category);
  const stems = nameStems.get(product.id);
  if (category === undefined || stems === undefined || stems.size === 0) {
    return null;
  }

  // Encaja por el nombre de su categoría (o por sus palabras clave)…
  const family = index.familyStems.get(category.id) ?? new Set();
  const tagStems = new Set(product.tags.flatMap((tag) => [...rootsOf(tag)]));
  if (overlap(stems, family) || overlap(tagStems, family)) {
    return null;
  }
  // …o porque se parece a los otros productos que ya están en ella.
  for (const other of products) {
    if (other.id !== product.id && other.category === product.category && overlap(stems, nameStems.get(other.id) ?? new Set())) {
      return null;
    }
  }

  const candidates = index.leaves.filter((leaf) => leaf.id !== category.id && overlap(stems, index.ownStems.get(leaf.id) ?? new Set()));
  if (candidates.length !== 1) {
    return null;
  }
  const suggested = candidates[0];
  return {
    kind: "category",
    productId: product.id,
    productName: displayName(product),
    message: `Está en «${category.name}», pero por el nombre parece de «${suggested.name}».`,
    signature: `category:${product.id}:${category.id}:${suggested.id}`,
    suggestedCategory: suggested.id,
  };
}

/**
 * ¿Dice el nombre qué es el producto?
 * @param {Product} product
 * @returns {ReviewNote | null}
 */
function nameNote(product) {
  const name = product.name.trim();
  if (name === "") {
    // Sin nombre no se puede publicar: ya lo exige la validación.
    return null;
  }
  /**
   * @param {string} message
   * @param {string} [hint]
   * @returns {ReviewNote}
   */
  const note = (message, hint) => ({
    kind: "name",
    productId: product.id,
    productName: name,
    message,
    hint,
    signature: `name:${product.id}:${normalizeText(name)}`,
  });

  if (/\(copia\)$/i.test(name)) {
    return note("El nombre todavía termina en «(copia)».");
  }
  // «Acondicionador 400 ml» dice qué es y cuánto trae; «Prestobarba» o «H y S», no.
  const sizes = wordsOf(name).filter((word) => /\d/.test(word));
  if (describingWords(name).length + sizes.length < MIN_NAME_FACTS) {
    return note("El nombre es muy corto.", "Di qué producto es y su tamaño o cantidad, como «Shampoo anticaspa 375 ml».");
  }
  return null;
}

/**
 * Nombre reducido a lo que lo distingue: sin tildes, mayúsculas, signos ni orden.
 * @param {string} name
 * @returns {string}
 */
function nameKey(name) {
  return wordsOf(name).sort().join(" ");
}

/**
 * Productos que se llaman igual que otro.
 * @param {readonly Product[]} products
 * @returns {ReviewNote[]}
 */
function duplicateNotes(products) {
  /** @type {Map<string, Product[]>} */
  const byName = new Map();
  for (const product of products) {
    const key = nameKey(product.name);
    if (key === "") {
      continue;
    }
    const sameName = byName.get(key);
    if (sameName === undefined) {
      byName.set(key, [product]);
    } else {
      sameName.push(product);
    }
  }

  /** @type {ReviewNote[]} */
  const notes = [];
  for (const [key, sameName] of byName) {
    if (sameName.length < 2) {
      continue;
    }
    for (const product of sameName) {
      const others = sameName.filter((other) => other.id !== product.id).map((other) => other.id);
      notes.push({
        kind: "duplicate",
        productId: product.id,
        productName: displayName(product),
        message: `Se llama igual que ${sentenceList(others)}.`,
        hint: "Si es otro tamaño o aroma, dilo en el nombre; si es el mismo producto, elimina uno.",
        signature: `duplicate:${product.id}:${key}`,
      });
    }
  }
  return notes;
}

/**
 * ¿Corresponde el enlace del producto a su nombre?
 *
 * Cambiar un enlace publicado tiene un costo (el anterior deja de funcionar),
 * así que solo se avisa de los casos claros: el enlace se quedó en las primeras
 * letras del nombre, o habla de otro producto.
 * @param {Product} product
 * @returns {ReviewNote | null}
 */
function linkNote(product) {
  const name = product.name.trim();
  if (name === "" || product.slug === "") {
    return null;
  }
  const wanted = slugify(name);
  if (wanted === product.slug) {
    return null;
  }
  // "jabon-2" es "jabon" con el número que distingue a dos productos del mismo nombre.
  const base = product.slug.replace(/-\d+$/, "");
  if (base === wanted) {
    return null;
  }

  const letters = (/** @type {string} */ text) => text.replaceAll("-", "").length;
  const tooShort = wanted.startsWith(base) && letters(base) < letters(wanted) * MIN_LINK_COVERAGE;
  const aboutSomethingElse = !overlap(rootsOf(base.replaceAll("-", " ")), rootsOf(name));
  if (!tooShort && !aboutSomethingElse) {
    return null;
  }
  return {
    kind: "link",
    productId: product.id,
    productName: name,
    message: `Su enlace es /p/${product.slug}.`,
    hint: "Para cambiarlo, pulsa «Usar el nombre actual en el enlace», debajo del nombre.",
    signature: `link:${product.id}:${product.slug}`,
  };
}

/**
 * ¿Tiene el producto una descripción de verdad?
 * @param {Product} product
 * @returns {ReviewNote | null}
 */
function descriptionNote(product) {
  const description = product.description.trim();
  if (description.length >= MIN_DESCRIPTION_LENGTH) {
    return null;
  }
  return {
    kind: "description",
    productId: product.id,
    productName: displayName(product),
    message: description === ""
      ? "No tiene descripción."
      : `Su descripción es solo «${description}».`,
    signature: `description:${product.id}:${normalizeText(description)}`,
  };
}

/* --------------------------------- Público --------------------------------- */

/**
 * Revisa el catálogo y los datos de la tienda.
 * @param {readonly Product[]} products
 * @param {readonly Category[]} categories
 * @param {StoreSettings} settings
 * @returns {ReviewNote[]}  En el orden en que conviene leerlos; vacío si no hay nada que revisar.
 */
export function reviewCatalog(products, categories, settings) {
  const index = indexCategories(categories);
  /** @type {Map<string, Set<string>>} */
  const nameStems = new Map(products.map((product) => [product.id, rootsOf(product.name)]));
  // Un producto oculto no se ve en la tienda: ni cuenta como «de ejemplo a la vista» ni hace falta
  // revisar todavía sus textos (se revisan cuando se vuelva a mostrar).
  const shown = products.filter((product) => product.hidden !== true);
  // Los productos de ejemplo se van a quitar: revisar uno por uno sus textos solo haría ruido.
  const samples = new Set(sampleProductIds(shown));
  const own = shown.filter((product) => !samples.has(product.id));

  /** @type {ReviewNote[]} */
  const notes = [...sampleNotes(shown), ...storeDataNotes(settings, own.length > 0)];
  /** @param {ReviewNote | null} note */
  const add = (note) => {
    if (note !== null) {
      notes.push(note);
    }
  };
  for (const product of own) {
    add(categoryNote(product, index, nameStems, products));
    add(nameNote(product));
    add(linkNote(product));
    add(descriptionNote(product));
  }
  notes.push(...duplicateNotes(own));

  const order = GROUPS.map((group) => group.kind);
  // sort() es estable: dentro de cada tipo se conserva el orden de la lista de productos.
  return notes.sort((first, second) => order.indexOf(first.kind) - order.indexOf(second.kind));
}

/**
 * Agrupa los avisos por tipo, con el título y el motivo de cada grupo.
 * @param {readonly ReviewNote[]} notes
 * @returns {ReviewGroup[]}  Solo los grupos que tienen algún aviso.
 */
export function groupNotes(notes) {
  /** @type {ReviewGroup[]} */
  const groups = [];
  for (const { kind, title, why } of GROUPS) {
    const ofKind = notes.filter((note) => note.kind === kind);
    if (ofKind.length > 0) {
      groups.push({ kind, title, why, notes: ofKind });
    }
  }
  return groups;
}

/**
 * Avisos que todavía no se han visto.
 * @param {readonly ReviewNote[]} notes
 * @param {ReadonlySet<string>} seen  Firmas de los avisos ya vistos.
 * @returns {ReviewNote[]}
 */
export function unseenNotes(notes, seen) {
  return notes.filter((note) => !seen.has(note.signature));
}

/**
 * Avisos de un producto.
 * @param {readonly ReviewNote[]} notes
 * @param {string} productId
 * @returns {ReviewNote[]}
 */
export function notesOfProduct(notes, productId) {
  return notes.filter((note) => note.productId === productId);
}
