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
 * Fotos de la galería.
 *
 * - Sin variante elegida (`null`): todas las del producto, empezando por la
 *   principal, que suele ser la de todos los tipos juntos.
 * - Con una variante que tiene foto propia: esa foto primero y después las del
 *   producto que no son de otra variante (la principal, un acercamiento…). Así,
 *   al elegir «Anticaspa» no aparecen los frascos de los demás tipos.
 * - Con una variante sin foto propia: todas las del producto.
 *
 * @param {Product} product
 * @param {ProductVariant | null} variant
 * @returns {string[]}
 */
export function galleryPhotos(product, variant) {
  if (variant === null || variant.image === undefined) {
    return product.images;
  }

  /** @type {Set<string>} */
  const variantPhotos = new Set();
  for (const candidate of product.variants) {
    if (candidate.image !== undefined) {
      variantPhotos.add(candidate.image);
    }
  }
  const shared = product.images.filter((src) => !variantPhotos.has(src));
  return [variant.image, ...shared];
}

/**
 * La foto con la que se abre la ficha: la principal del producto. La ficha se
 * abre sin variante elegida, así que es la misma que se ve en la tarjeta.
 * @param {Product} product
 * @returns {string | undefined} undefined si el producto no tiene fotos.
 */
export function openingPhoto(product) {
  return galleryPhotos(product, null)[0];
}
