// @ts-check

/**
 * @file Qué productos del catálogo exportable van como «familia».
 * Responsabilidad única: decidir, de un producto con variantes, cuáles se
 * enseñan una por una —cada tipo con su foto y su nombre— en el catálogo en
 * PDF o en imágenes, si cada una debe decir su precio, y cómo se resume esa
 * lista en la tarjeta del producto.
 * Funciones puras: se prueban en Node (tests/catalog-export.test.js).
 */

import { listPrice } from "../../domain/line-price.js";
import { pluralVariantName } from "../../domain/variant-kinds.js";

/** @typedef {import("../../types.js").Product} Product */
/** @typedef {import("../../types.js").ProductVariant} ProductVariant */

/**
 * Lo que se eligió al pedir el catálogo y que cambia qué variantes salen.
 * @typedef {Object} FamilyOptions
 * @property {boolean} showTypes       Enseñar los tipos de cada producto, uno por uno.
 * @property {boolean} includeSoldOut  Incluir también lo agotado (marcado como tal).
 */

/**
 * Un producto que el catálogo enseña con sus variantes al lado.
 * @typedef {Object} ProductFamily
 * @property {ProductVariant[]} members  Las variantes que salen, una por celda y en su orden.
 * @property {boolean} priced            No todas cuestan lo mismo: cada celda dice su precio.
 */

/**
 * La familia de un producto: las variantes que el catálogo enseña una por una.
 *
 * Solo forma familia un producto cuyas variantes tienen foto propia: es lo que
 * hay que ver para elegir (catorce envases distintos). Sin fotos —aromas con un
 * círculo de color—, sus nombres caben en una línea de la tarjeta y enseñar
 * catorce veces la misma foto no ayudaría a nadie.
 *
 * Las agotadas no se anuncian en un catálogo que se reparte (quien lo recibe
 * las pediría), salvo que se haya pedido incluir lo agotado.
 *
 * @param {Product} product
 * @param {FamilyOptions} options
 * @returns {ProductFamily | null} null si el producto va como una tarjeta más.
 */
export function productFamily(product, options) {
  if (!options.showTypes || product.variants.length < 2) {
    return null;
  }
  const hasTypePhotos = product.variants.some((variant) => variant.image !== undefined);
  if (!hasTypePhotos) {
    return null;
  }

  const members = options.includeSoldOut
    ? [...product.variants]
    : product.variants.filter((variant) => variant.soldOut !== true);
  if (members.length === 0) {
    return null;
  }

  // Si todas cuestan lo mismo, el precio de la tarjeta ya lo dice todo; si no, cada celda dice el suyo.
  const firstPrice = listPrice(product, members[0]);
  const priced = members.some((variant) => listPrice(product, variant) !== firstPrice);
  return { members, priced };
}

/**
 * Cuántas variantes enseña la familia, dicho con su nombre: «14 tipos», «1 tipo».
 * @param {Product} product
 * @param {number} count
 * @returns {string}
 */
export function familyCountLabel(product, count) {
  if (count === 1) {
    const one = product.variantName.trim().toLowerCase();
    return `1 ${one === "" ? "opción" : one}`;
  }
  return `${count} ${pluralVariantName(product.variantName)}`;
}
