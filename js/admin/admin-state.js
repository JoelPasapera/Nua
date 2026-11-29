// @ts-check

/**
 * @file Estado del panel de administración.
 * Responsabilidad única: guardar el catálogo que se está editando y ofrecer las
 * operaciones permitidas (crear, editar, borrar, seleccionar), marcando si hay
 * cambios sin guardar.
 *
 * Reutiliza el almacén observable de la tienda (js/core/store.js).
 */

import { createStore } from "../core/store.js";
import { nextProductId, slugify, uniqueSlug } from "./slug.js";

/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("../types.js").Category} Category */
/** @typedef {import("../data/store-settings.js").StoreSettings} StoreSettings */

/**
 * @typedef {Object} AdminState
 * @property {Category[]} categories
 * @property {Product[]} products
 * @property {StoreSettings} settings  WhatsApp y Yape (data/tienda.json).
 * @property {string | null} selectedId
 * @property {boolean} dirty         Hay cambios sin guardar.
 * @property {string | null} savedAt Fecha ISO del último guardado de esta sesión.
 * @property {number} revision       Sube con cada cambio en bloque, para que el formulario se vuelva a pintar.
 */

/** @typedef {ReturnType<typeof createAdminState>} AdminStore */

/**
 * Fecha de hoy en formato AAAA-MM-DD (hora local).
 * @returns {string}
 */
function today() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Producto vacío listo para rellenar.
 * @param {string} id
 * @param {string} category
 * @returns {Product}
 */
export function blankProduct(id, category) {
  return {
    id,
    slug: "",
    name: "",
    brand: "Núa",
    category,
    price: 0,
    rating: 0,
    reviews: 0,
    stock: 10,
    createdAt: today(),
    tags: [],
    description: "",
    specs: [],
    thumbnail: "",
    images: [],
    variantName: "Aroma",
    variants: [{ id: "unica", label: "Única" }],
  };
}

/**
 * Prepara un producto para editarlo: las fotos propias de cada variante pasan a
 * formar parte de la galería del producto (el editor elige la foto de cada
 * variante entre las fotos del producto). Se añaden al final para no cambiar
 * la foto principal ni la segunda.
 * @param {Product} product
 * @returns {Product}
 */
export function normalizeForEditing(product) {
  const images = [...product.images];
  for (const variant of product.variants) {
    if (variant.image !== undefined && !images.includes(variant.image)) {
      images.push(variant.image);
    }
  }
  return { ...product, images };
}

/**
 * @param {{ categories: Category[], products: Product[] }} catalog
 * @param {StoreSettings} settings
 */
export function createAdminState(catalog, settings) {
  const store = createStore(/** @type {AdminState} */ ({
    categories: structuredClone(catalog.categories),
    products: structuredClone(catalog.products).map(normalizeForEditing),
    settings: structuredClone(settings),
    selectedId: catalog.products[0]?.id ?? null,
    dirty: false,
    savedAt: null,
    revision: 0,
  }));

  /**
   * Slugs ocupados por otros productos.
   * @param {string} exceptId
   * @returns {Set<string>}
   */
  function takenSlugs(exceptId) {
    return new Set(store.getState().products.filter((product) => product.id !== exceptId).map((product) => product.slug));
  }

  return {
    store,

    /** @returns {Product | null} */
    selected() {
      const state = store.getState();
      return state.products.find((product) => product.id === state.selectedId) ?? null;
    },

    /** @param {string | null} id */
    select(id) {
      store.update((state) => ({ ...state, selectedId: id }));
    },

    /**
     * Crea un producto nuevo al principio de la lista y lo selecciona.
     * @returns {Product}
     */
    addProduct() {
      const state = store.getState();
      const firstLeaf = state.categories.find((category) => category.parent !== undefined) ?? state.categories[0];
      const product = blankProduct(nextProductId(state.products.map((item) => item.id)), firstLeaf?.id ?? "");
      store.update((current) => ({ ...current, products: [product, ...current.products], selectedId: product.id, dirty: true }));
      return product;
    },

    /**
     * Copia un producto (útil para crear uno parecido).
     * @param {string} id
     */
    duplicateProduct(id) {
      const state = store.getState();
      const source = state.products.find((product) => product.id === id);
      if (source === undefined) {
        return;
      }
      const copy = structuredClone(source);
      copy.id = nextProductId(state.products.map((item) => item.id));
      copy.name = `${source.name} (copia)`;
      copy.slug = uniqueSlug(slugify(copy.name), takenSlugs(copy.id));
      copy.rating = 0;
      copy.reviews = 0;
      copy.createdAt = today();
      const index = state.products.indexOf(source);
      const products = [...state.products];
      products.splice(index + 1, 0, copy);
      store.update((current) => ({ ...current, products, selectedId: copy.id, dirty: true }));
    },

    /**
     * Aplica un cambio a un producto. Si cambia el nombre de un producto que aún
     * no tiene enlace propio, el enlace (slug) se genera a partir del nombre.
     * @param {string} id
     * @param {(product: Product) => Product} change
     */
    updateProduct(id, change) {
      store.update((state) => {
        const products = state.products.map((product) => {
          if (product.id !== id) {
            return product;
          }
          const next = change(product);
          if (next.slug === "" && next.name.trim() !== "") {
            return { ...next, slug: uniqueSlug(slugify(next.name), takenSlugs(id)) };
          }
          return next;
        });
        return { ...state, products, dirty: true };
      });
    },

    /** @param {string} id */
    removeProduct(id) {
      store.update((state) => {
        const index = state.products.findIndex((product) => product.id === id);
        const products = state.products.filter((product) => product.id !== id);
        const neighbor = products[Math.min(index, products.length - 1)] ?? null;
        return { ...state, products, selectedId: neighbor?.id ?? null, dirty: true };
      });
    },

    /** Borra todos los productos (para empezar el catálogo desde cero). */
    removeAll() {
      store.update((state) => ({ ...state, products: [], selectedId: null, dirty: true }));
    },

    /** Quita las valoraciones de ejemplo: en la tienda real deben ser de clientes. */
    clearRatings() {
      store.update((state) => ({
        ...state,
        products: state.products.map((product) => ({ ...product, rating: 0, reviews: 0 })),
        dirty: true,
      }));
    },

    /**
     * @param {string} name
     * @param {string | undefined} parent
     * @returns {Category}
     */
    addCategory(name, parent) {
      const state = store.getState();
      const id = uniqueSlug(slugify(name), new Set(state.categories.map((category) => category.id)));
      /** @type {Category} */
      const category = parent === undefined ? { id, name: name.trim() } : { id, name: name.trim(), parent };

      // Se inserta tras el departamento y sus subcategorías, para conservar el orden.
      const categories = [...state.categories];
      if (parent === undefined) {
        categories.push(category);
      } else {
        let insertAt = categories.findIndex((item) => item.id === parent) + 1;
        while (insertAt < categories.length && categories[insertAt].parent === parent) {
          insertAt += 1;
        }
        categories.splice(insertAt, 0, category);
      }
      store.update((current) => ({ ...current, categories, dirty: true }));
      return category;
    },

    /**
     * Reemplaza los datos de la tienda (WhatsApp y Yape).
     * @param {StoreSettings} settings
     */
    updateSettings(settings) {
      store.update((state) => ({ ...state, settings: structuredClone(settings), dirty: true }));
    },

    /**
     * Reemplaza la lista de productos de una vez (cambios en bloque, importación).
     * Devuelve la lista anterior, para poder deshacer.
     * @param {Product[]} products
     * @returns {Product[]}
     */
    replaceProducts(products) {
      const previous = store.getState().products;
      store.update((state) => {
        const selectedExists = products.some((product) => product.id === state.selectedId);
        return {
          ...state,
          products,
          selectedId: selectedExists ? state.selectedId : products[0]?.id ?? null,
          dirty: true,
          revision: state.revision + 1,
        };
      });
      return previous;
    },

    /**
     * Reemplaza categorías y productos de una vez (editor de categorías).
     * Devuelve lo anterior, para poder deshacer.
     * @param {Category[]} categories
     * @param {Product[]} products
     * @returns {{ categories: Category[], products: Product[] }}
     */
    replaceCatalog(categories, products) {
      const state = store.getState();
      const previous = { categories: state.categories, products: state.products };
      store.update((current) => ({ ...current, categories, products, dirty: true, revision: current.revision + 1 }));
      return previous;
    },

    markSaved() {
      store.update((state) => ({ ...state, dirty: false, savedAt: new Date().toISOString() }));
    },
  };
}
