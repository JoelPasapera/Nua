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
import { SINGLE_VARIANT_ID } from "../data/commerce-rules.js";
import { DEFAULT_VARIANT_KIND } from "../domain/variant-kinds.js";
import { nextProductId, slugify, uniqueSlug } from "./slug.js";
import { EMPTY_LEDGER } from "./stock/stock-ledger.js";

/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("../types.js").Category} Category */
/** @typedef {import("../data/store-settings.js").StoreSettings} StoreSettings */
/** @typedef {import("./stock/stock-ledger.js").StockLedger} StockLedger */

/**
 * @typedef {Object} AdminState
 * @property {Category[]} categories
 * @property {Product[]} products
 * @property {StoreSettings} settings  WhatsApp y Yape (data/tienda.json).
 * @property {StockLedger} stockLedger  Pedidos cuyo stock ya se descontó (data/stock-pedidos.json).
 * @property {readonly string[]} popular
 *   Ids de los productos más pedidos, en orden (js/admin/stats/popular-products.js). Se publica con el catálogo.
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
    variantName: DEFAULT_VARIANT_KIND,
    variants: [{ id: SINGLE_VARIANT_ID, label: "Única" }],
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
 * @param {{ categories: Category[], products: Product[], popular?: readonly string[] }} catalog
 * @param {StoreSettings} settings
 * @param {StockLedger} [stockLedger]  Pedidos ya descontados del stock; vacío si la tienda aún no lo usa.
 */
export function createAdminState(catalog, settings, stockLedger = EMPTY_LEDGER) {
  const store = createStore(/** @type {AdminState} */ ({
    categories: structuredClone(catalog.categories),
    products: structuredClone(catalog.products).map(normalizeForEditing),
    settings: structuredClone(settings),
    stockLedger,
    popular: [...(catalog.popular ?? [])],
    selectedId: catalog.products[0]?.id ?? null,
    dirty: false,
    savedAt: null,
    revision: 0,
  }));

  /**
   * Productos que ya están publicados: los que vinieron del catálogo y los que
   * se guardaron en esta sesión. Su enlace (slug) no cambia nunca, porque ya
   * puede estar compartido en WhatsApp o indexado por Google.
   * Un producto que no está aquí es un borrador: su enlace sigue al nombre
   * mientras se escribe, y queda fijo al publicarlo por primera vez.
   * @type {Set<string>}
   */
  let publishedIds = new Set(catalog.products.map((product) => product.id));

  /**
   * Slugs ocupados por otros productos.
   * @param {string} exceptId
   * @returns {Set<string>}
   */
  function takenSlugs(exceptId) {
    return new Set(store.getState().products.filter((product) => product.id !== exceptId).map((product) => product.slug));
  }

  /**
   * Enlace que le tocaría a un producto si se hiciera hoy a partir de su nombre.
   * @param {string} id
   * @returns {string} "" si el producto no existe o no tiene nombre.
   */
  function slugFromName(id) {
    const product = store.getState().products.find((item) => item.id === id);
    const name = product === undefined ? "" : product.name.trim();
    return name === "" ? "" : uniqueSlug(slugify(name), takenSlugs(id));
  }

  return {
    store,

    /**
     * ¿El producto aún no se ha publicado? (su enlace todavía puede cambiar)
     * @param {string} id
     * @returns {boolean}
     */
    isDraft(id) {
      return !publishedIds.has(id);
    },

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
     *
     * Nace sin categoría, y hay que elegirla antes de publicar. Si naciera en
     * la primera de la lista, bastaría con olvidarse de cambiarla para que un
     * shampoo quedara publicado entre los jabones.
     * @returns {Product}
     */
    addProduct() {
      const state = store.getState();
      const product = blankProduct(nextProductId(state.products.map((item) => item.id)), "");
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
     * Aplica un cambio a un producto.
     *
     * El enlace (slug) de un borrador se recalcula con cada cambio de nombre:
     * así termina siendo el nombre completo ("jabon-de-coco-100-g") y no lo
     * que había escrito en la primera pulsación ("j"). El de un producto ya
     * publicado no se toca aunque se le cambie el nombre.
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
          const name = next.name.trim();
          const followsName = !publishedIds.has(id) || next.slug === "";
          if (!followsName) {
            return next;
          }
          const slug = name === "" ? "" : uniqueSlug(slugify(name), takenSlugs(id));
          return next.slug === slug ? next : { ...next, slug };
        });
        return { ...state, products, dirty: true };
      });
    },

    /**
     * Enlace que tendría el producto si siguiera a su nombre actual. Sirve para
     * ofrecer «rehacer el enlace» solo cuando cambiaría algo.
     * @param {string} id
     * @returns {string} "" si el producto no existe o no tiene nombre.
     */
    slugFromName(id) {
      return slugFromName(id);
    },

    /**
     * Rehace el enlace de un producto a partir de su nombre, aunque ya esté
     * publicado.
     *
     * Es la única manera de cambiar un enlace publicado y hay que pedirla a
     * propósito (el formulario la confirma antes): el enlace anterior deja de
     * abrir el producto. Existe para arreglar un enlace que quedó mal, por
     * ejemplo de una sola letra.
     * @param {string} id
     * @returns {boolean} true si el enlace cambió.
     */
    regenerateSlug(id) {
      const slug = slugFromName(id);
      const product = store.getState().products.find((item) => item.id === id);
      if (product === undefined || slug === "" || slug === product.slug) {
        return false;
      }
      store.update((state) => ({
        ...state,
        products: state.products.map((item) => (item.id === id ? { ...item, slug } : item)),
        dirty: true,
      }));
      return true;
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
     * Guarda la lista de productos más pedidos recién calculada.
     *
     * No cuenta como «cambio sin publicar»: es un dato que sale solo de los
     * pedidos, no algo que el dueño haya editado. Viaja con la próxima
     * publicación, sea cual sea su motivo.
     * @param {readonly string[]} popular
     * @returns {void}
     */
    setPopular(popular) {
      store.update((state) => {
        const unchanged = state.popular.length === popular.length && state.popular.every((id, index) => id === popular[index]);
        return unchanged ? state : { ...state, popular: [...popular] };
      });
    },

    /**
     * Deja el stock cuadrado con los pedidos: los productos con su stock nuevo
     * y la cuenta de pedidos ya descontados van juntos, en un solo cambio,
     * para que nunca se guarde uno sin el otro (js/admin/stock/stock-ledger.js).
     * @param {Product[]} products
     * @param {StockLedger} stockLedger
     * @returns {void}
     */
    applyStockMoves(products, stockLedger) {
      store.update((state) => ({ ...state, products, stockLedger, dirty: true, revision: state.revision + 1 }));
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

    /**
     * Da por guardado lo que se acaba de publicar o guardar.
     *
     * Publicar tarda unos segundos y el formulario sigue abierto: si en ese
     * rato se cambió algo más, eso no se subió y sigue pendiente. Como el
     * estado es inmutable, «mismas listas» equivale a «mismo contenido».
     * @param {Pick<AdminState, "products" | "categories" | "settings" | "stockLedger">} published  El estado que se guardó.
     * @returns {boolean} true si no quedó nada pendiente.
     */
    markSaved(published) {
      publishedIds = new Set(published.products.map((product) => product.id));
      store.update((state) => {
        const nothingNewer = state.products === published.products
          && state.categories === published.categories
          && state.settings === published.settings
          && state.stockLedger === published.stockLedger;
        return { ...state, dirty: !nothingNewer, savedAt: new Date().toISOString() };
      });
      return !store.getState().dirty;
    },
  };
}
