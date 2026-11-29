// @ts-check

/**
 * @file Catálogo como hoja de cálculo.
 * Responsabilidad única: convertir los productos en filas para descargarlas
 * en Excel, con las mismas columnas que reconoce la importación. Así se puede
 * descargar, cambiar precios o stock en Excel y volver a subir.
 */

/** @typedef {import("../../types.js").Product} Product */
/** @typedef {import("../../types.js").Category} Category */
/** @typedef {import("./xlsx-writer.js").CellValue} CellValue */

export const SHEET_HEADERS = Object.freeze(["Código", "Nombre", "Categoría", "Marca", "Precio", "Precio anterior", "Oferta hasta", "Stock", "Descripción"]);

/** Ancho de cada columna en caracteres. */
export const SHEET_WIDTHS = Object.freeze([10, 42, 34, 14, 10, 15, 13, 8, 60]);

/** Columnas de dinero (Precio y Precio anterior), con dos decimales. */
export const MONEY_COLUMNS = new Set([4, 5]);

/**
 * "Cuidado del cabello > Shampoo" (o solo el nombre si es un departamento).
 * @param {string} categoryId
 * @param {readonly Category[]} categories
 * @returns {string}
 */
export function categoryLabel(categoryId, categories) {
  const category = categories.find((item) => item.id === categoryId);
  if (category === undefined) {
    return categoryId;
  }
  const parent = categories.find((item) => item.id === category.parent);
  return parent === undefined ? category.name : `${parent.name} > ${category.name}`;
}

/**
 * @param {readonly Product[]} products
 * @param {readonly Category[]} categories
 * @returns {CellValue[][]} Con el encabezado en la primera fila.
 */
export function catalogRows(products, categories) {
  return [
    [...SHEET_HEADERS],
    ...products.map((product) => [
      product.id,
      product.name,
      categoryLabel(product.category, categories),
      product.brand,
      product.price / 100,
      product.compareAt === undefined ? null : product.compareAt / 100,
      product.compareAt === undefined ? null : product.saleEndsAt ?? null,
      product.stock,
      product.description,
    ]),
  ];
}
