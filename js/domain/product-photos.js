// @ts-check

/**
 * @file Fotos de un producto en su ficha.
 * Responsabilidad única: decidir qué fotos enseña la galería, cuáles se ven
 * desde cada variante y en qué orden.
 *
 * Lo usan la ficha (js/ui/product-dialog.js) y el servidor, que al abrir la
 * página de un producto pide por adelantado la primera (server/store-page.js):
 * así las dos mitades hablan siempre de la misma foto.
 */

/** @typedef {import("../types.js").Product} Product */

/**
 * Foto de una variante, con el nombre que la rotula en el visor.
 * @typedef {Object} VariantPhoto
 * @property {string} variantId
 * @property {string} label  Nombre de la variante ("Hidratación").
 * @property {string} src    Ruta de la foto en su versión de la ficha.
 */

/**
 * Fotos de la galería de la ficha: la principal y las que no son de ninguna
 * variante (un afiche, un acercamiento, la foto de todos los tipos juntos).
 *
 * Las fotos propias de cada variante no se repiten aquí: se ven en su fila de
 * la ficha, con su nombre al lado. Un producto con catorce tipos enseñaba las
 * mismas catorce fotos dos veces, y la ficha medía el doble.
 *
 * La principal va siempre, aunque sea la de una variante: es la foto con la
 * que se reconoce el producto en su tarjeta.
 *
 * @param {Product} product
 * @returns {string[]}
 */
export function galleryPhotos(product) {
  /** @type {Set<string>} */
  const ownedByVariants = new Set();
  for (const variant of product.variants) {
    if (variant.image !== undefined) {
      ownedByVariants.add(variant.image);
    }
  }

  return product.images.filter((src, index) => index === 0 || !ownedByVariants.has(src));
}

/**
 * Fotos de las variantes que tienen una propia, en el orden del producto.
 * @param {Product} product
 * @returns {VariantPhoto[]}
 */
export function variantPhotos(product) {
  /** @type {VariantPhoto[]} */
  const photos = [];
  for (const variant of product.variants) {
    if (variant.image !== undefined) {
      photos.push({ variantId: variant.id, label: variant.label, src: variant.image });
    }
  }
  return photos;
}

/**
 * La foto con la que se abre la ficha: la principal del producto, la misma que
 * se ve en la tarjeta.
 * @param {Product} product
 * @returns {string | undefined} undefined si el producto no tiene fotos.
 */
export function openingPhoto(product) {
  return galleryPhotos(product)[0];
}
