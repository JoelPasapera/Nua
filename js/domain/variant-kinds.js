// @ts-check

/**
 * @file Nombres de lo que cambia entre variantes: «Tipo», «Aroma», «Presentación»…
 * Responsabilidad única: la lista que ofrece el panel y el ejemplo que acompaña
 * a cada uno.
 *
 * El nombre se guarda tal cual en `product.variantName`; un producto puede usar
 * uno que no esté en la lista (el panel lo permite con «Otro…»). La tienda lo
 * usa en minúscula dentro de sus frases («Elige cuántas unidades de cada tipo»),
 * que valen para cualquier nombre, sea cual sea su género.
 */

/**
 * @typedef {Object} VariantKind
 * @property {string} name      Como se escribe en el panel y en la ficha.
 * @property {string} example   Ejemplo de nombre de variante, para los campos vacíos del panel.
 */

/** Lo que ofrece el panel, en este orden. «Tipo» primero: es como lo llama el negocio. */
/** @type {readonly VariantKind[]} */
export const VARIANT_KINDS = Object.freeze([
  { name: "Tipo", example: "Anticaspa" },
  { name: "Aroma", example: "Lavanda" },
  { name: "Presentación", example: "375 ml" },
  { name: "Color", example: "Azul" },
  { name: "Talla", example: "M" },
  { name: "Tamaño", example: "Grande" },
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

/** Vocal acentuada → sin acento, para los plurales que lo pierden («presentación» → «presentaciones»). */
const UNACCENTED = Object.freeze(new Map([["á", "a"], ["é", "e"], ["í", "i"], ["ó", "o"], ["ú", "u"]]));

/**
 * Plural en español de un nombre de variante, en minúscula: "Tipo" → "tipos",
 * "Color" → "colores", "Presentación" → "presentaciones", "Luz" → "luces".
 * Sirve para cualquier nombre que escriba el dueño, no solo para los de la lista.
 * @param {string} word
 * @returns {string}
 */
export function pluralVariantName(word) {
  const lower = word.trim().toLowerCase();
  if (lower === "") {
    return "opciones";
  }
  // Termina en vocal: basta una «s» («aroma» → «aromas», «café» → «cafés»).
  if (/[aeiouáéó]$/.test(lower)) {
    return `${lower}s`;
  }
  // «luz» → «luces».
  if (lower.endsWith("z")) {
    return `${lower.slice(0, -1)}ces`;
  }
  // Aguda terminada en «n» o «s»: al añadir «es» el acento sobra («presentación» → «presentaciones»).
  const accented = /([áéíóú])([ns])$/.exec(lower);
  if (accented !== null) {
    const plain = UNACCENTED.get(accented[1]) ?? accented[1];
    return `${lower.slice(0, -2)}${plain}${accented[2]}es`;
  }
  return `${lower}es`;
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
