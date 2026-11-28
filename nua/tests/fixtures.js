/**
 * @file Datos mínimos de prueba para el dominio.
 * Catálogo pequeño y controlado: los resultados esperados se calculan a mano.
 *
 * Nota: las pruebas no llevan `// @ts-check` porque eso exigiría instalar los
 * tipos de Node (@types/node), y el proyecto evita dependencias.
 */

/** @typedef {import("../js/types.js").Product} Product */
/** @typedef {import("../js/types.js").Category} Category */

/** @type {Category[]} */
export const CATEGORIES = [
  { id: "hogar", name: "Hogar" },
  { id: "cocina", name: "Cocina", parent: "hogar" },
  { id: "electro", name: "Electrohogar", parent: "hogar" },
  { id: "moda", name: "Moda" },
  { id: "mujer", name: "Mujer", parent: "moda" },
  { id: "belleza", name: "Belleza" },
];

/**
 * Crea un producto con valores por defecto razonables.
 * @param {Partial<Product> & { id: string }} overrides
 * @returns {Product}
 */
export function makeProduct(overrides) {
  return {
    slug: overrides.id,
    name: `Producto ${overrides.id}`,
    brand: "Marca",
    category: "cocina",
    price: 1000,
    rating: 4,
    reviews: 10,
    stock: 10,
    createdAt: "2026-01-01",
    tags: [],
    description: "Descripción.",
    specs: [],
    thumbnail: "a.webp",
    images: ["a.webp"],
    variantName: "Opción",
    variants: [{ id: "unica", label: "Única" }],
    ...overrides,
  };
}

/** @type {Product[]} */
export const PRODUCTS = [
  makeProduct({ id: "sarten", name: "Sartén antiadherente", brand: "Cocina Viva", category: "cocina", price: 6990, compareAt: 8990, rating: 4.8, reviews: 300, tags: ["sartén", "inducción"] }),
  makeProduct({ id: "olla", name: "Olla de acero", brand: "Cocina Viva", category: "cocina", price: 11990, rating: 4.5, reviews: 80, tags: ["olla", "inducción"] }),
  makeProduct({ id: "licuadora", name: "Licuadora de vidrio", brand: "Hogara", category: "electro", price: 18990, rating: 4.9, reviews: 120 }),
  makeProduct({ id: "microondas", name: "Horno microondas", brand: "Hogara", category: "electro", price: 32990, stock: 0, rating: 4.7, reviews: 50 }),
  makeProduct({
    id: "vestido",
    name: "Vestido de lino",
    brand: "Lúcuma",
    category: "mujer",
    price: 13990,
    rating: 4.2,
    reviews: 40,
    variantName: "Talla",
    variants: [{ id: "s", label: "S" }, { id: "m", label: "M" }],
  }),
  makeProduct({ id: "labial", name: "Labial rojo mate", brand: "Brillo", category: "belleza", price: 3490, rating: 4.4, reviews: 70 }),
];
