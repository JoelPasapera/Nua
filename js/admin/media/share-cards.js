// @ts-check

/**
 * @file Tarjetas de todos los productos, para publicar.
 * Responsabilidad única: generar la tarjeta para compartir de cada producto
 * con foto y decidir su ruta en el repositorio, junto a sus fotos.
 *
 * Se regeneran todas en cada publicación (son unos milisegundos por producto),
 * así siempre muestran el nombre y el precio actuales. El sha de Git hace que
 * las que no cambiaron no se vuelvan a subir.
 */

import { renderShareCard } from "./share-card.js";

/** @typedef {import("../../types.js").Product} Product */

/**
 * @typedef {Object} ShareCards
 * @property {Array<{ path: string, data: Blob }>} files
 * @property {Map<string, string>} paths  id del producto → ruta de su tarjeta.
 */

/**
 * Ruta de la tarjeta: en la carpeta de la foto principal, con el id del
 * producto en el nombre (dos productos duplicados pueden compartir carpeta).
 * @param {Product} product
 * @returns {string}
 */
export function shareCardPath(product) {
  const photo = product.images[0];
  const folder = photo.slice(0, photo.lastIndexOf("/"));
  return `${folder}/compartir-${product.id}.jpg`;
}

/**
 * @param {readonly Product[]} products
 * @param {(done: number, total: number) => void} [onProgress]
 * @returns {Promise<ShareCards>}
 */
export async function buildShareCards(products, onProgress) {
  const withPhoto = products.filter((product) => product.images.length > 0);
  /** @type {ShareCards} */
  const result = { files: [], paths: new Map() };

  for (let index = 0; index < withPhoto.length; index += 1) {
    const product = withPhoto[index];
    onProgress?.(index + 1, withPhoto.length);
    try {
      const data = await renderShareCard(product);
      const path = shareCardPath(product);
      result.files.push({ path, data });
      result.paths.set(product.id, path);
    } catch (error) {
      // Una foto que no carga no debe impedir publicar: ese producto se comparte con su foto normal.
      console.warn(`[tarjetas] ${product.name}:`, error);
    }
  }
  return result;
}
