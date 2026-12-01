// @ts-check

/**
 * @file Fotos de un producto en su ficha.
 * Responsabilidad única: decidir qué fotos enseña la galería y en qué orden.
 *
 * Lo usan la ficha (js/ui/product-dialog.js) y el servidor, que al abrir la
 * página de un producto pide por adelantado la primera (server/store-page.js):
 * así las dos mitades hablan siempre de la misma foto.
 */

/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("../types.js").ProductVariant} ProductVariant */

/**
 * Fotos de la galería para una variante: su foto propia primero y después el
 * resto de fotos del producto (la de grupo o el acercamiento).
 * @param {Product} product
 * @param {ProductVariant} variant
 * @returns {string[]}
 */
export function galleryPhotos(product, variant) {
  if (variant.image === undefined) {
    return product.images;
  }
  const others = product.images.filter((src) => src !== variant.image && src !== product.variants[0].image);
  return [variant.image, ...others];
}

/**
 * La foto con la que se abre la ficha: la primera de su primera variante.
 * @param {Product} product
 * @returns {string | undefined} undefined si el producto no tiene fotos.
 */
export function openingPhoto(product) {
  return galleryPhotos(product, product.variants[0])[0];
}
