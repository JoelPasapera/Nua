// @ts-check

/**
 * @file Nombres de lo que cambia entre variantes: «Tipo», «Aroma», «Presentación»…
 * Responsabilidad única: la lista que ofrece el panel y las frases que la tienda
 * arma con ese nombre («Elige un tipo», «Elige una presentación»).
 *
 * El nombre se guarda tal cual en `product.variantName`; un producto puede usar
 * uno que no esté en la lista (el panel lo permite con «Otro…»).
 */

/**
 * @typedef {Object} VariantKind
 * @property {string} name      Como se escribe en el panel y en la ficha.
 * @property {"m" | "f"} gender Para el artículo: «un tipo», «una presentación».
 * @property {string} example   Ejemplo de nombre de variante, para los campos vacíos del panel.
 */

/** Lo que ofrece el panel, en este orden. «Tipo» primero: es como lo llama el negocio. */
/** @type {readonly VariantKind[]} */
export const VARIANT_KINDS = Object.freeze([
  { name: "Tipo", gender: "m", example: "Anticaspa" },
  { name: "Aroma", gender: "m", example: "Lavanda" },
  { name: "Presentación", gender: "f", example: "375 ml" },
  { name: "Color", gender: "m", example: "Azul" },
  { name: "Talla", gender: "f", example: "M" },
  { name: "Tamaño", gender: "m", example: "Grande" },
]);

/** Con el que empieza un producto nuevo. */
export const DEFAULT_VARIANT_KIND = "Tipo";

/**
 * Busca un nombre en la lista, sin distinguir mayúsculas.
 * @param {string} name
 * @returns {VariantKind | undefined}
 */
export function findVariantKind(name) {
  const wanted = name.trim().toLowerCase();
  return VARIANT_KINDS.find((kind) => kind.name.toLowerCase() === wanted);
}

/**
 * Frase del botón de la ficha mientras no se ha elegido variante.
 * Con un nombre que no está en la lista no se adivina el género: «Elige una opción».
 * @param {string} variantName
 * @returns {string}
 */
export function chooseVariantText(variantName) {
  const kind = findVariantKind(variantName);
  if (kind === undefined) {
    return "Elige una opción";
  }
  const article = kind.gender === "f" ? "una" : "un";
  return `Elige ${article} ${kind.name.toLowerCase()}`;
}

/**
 * Ejemplo para el nombre de una variante vacía en el panel.
 * @param {string} variantName
 * @returns {string}
 */
export function variantExample(variantName) {
  const kind = findVariantKind(variantName);
  if (kind === undefined) {
    return "Nombre";
  }
  return kind.example;
}
