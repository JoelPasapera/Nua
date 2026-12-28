// @ts-check

/**
 * @file Validación y escritura del catálogo editado.
 * Responsabilidad única: comprobar que cada producto está completo y convertir
 * el estado del panel en el JSON que lee la tienda (data/catalogo.json).
 * Funciones puras, sin DOM.
 */

import { thumbOf, zoomOf } from "./image-store.js";
import { regularPriceOf, wholesaleIssue } from "../domain/line-price.js";
import { isSaleActive } from "../domain/sale-window.js";

/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("../types.js").Category} Category */

/** Marca con la que sale en la tienda un producto al que no se le escribió ninguna. */
export const DEFAULT_BRAND = "Núa";

/**
 * @typedef {Object} ValidationIssue
 * @property {string} productId
 * @property {string} productName
 * @property {string} message
 */

/**
 * Revisa todos los productos. Una lista vacía significa que se puede guardar.
 * @param {readonly Product[]} products
 * @param {readonly Category[]} categories
 * @returns {ValidationIssue[]}
 */
export function validateCatalog(products, categories) {
  const categoryIds = new Set(categories.map((category) => category.id));
  /** @type {ValidationIssue[]} */
  const issues = [];
  /** @type {Map<string, number>} */
  const slugCount = new Map();
  for (const product of products) {
    slugCount.set(product.slug, (slugCount.get(product.slug) ?? 0) + 1);
  }

  for (const product of products) {
    const name = product.name.trim() === "" ? "(sin nombre)" : product.name;
    /** @param {string} message */
    const add = (message) => issues.push({ productId: product.id, productName: name, message });

    if (product.name.trim() === "") {
      add("Falta el nombre.");
    }
    if (!Number.isInteger(product.price) || product.price <= 0) {
      add("El precio debe ser mayor que cero.");
    }
    if (product.compareAt !== undefined && product.compareAt <= product.price) {
      add("El precio anterior debe ser mayor que el precio actual (o déjalo vacío).");
    }
    if (product.saleEndsAt !== undefined && product.compareAt !== undefined && !isSaleActive(product.saleEndsAt)) {
      add("La fecha de fin de la oferta ya pasó: cámbiala o quita la oferta.");
    }
    if (!Number.isInteger(product.stock) || product.stock < 0) {
      add("El stock debe ser un número entero, 0 o más.");
    }
    if (!categoryIds.has(product.category)) {
      add("Elige una categoría.");
    }
    if (product.images.length === 0) {
      add("Sube al menos una foto.");
    }
    if ((slugCount.get(product.slug) ?? 0) > 1) {
      add("Hay otro producto con el mismo nombre de enlace. Cambia un poco el nombre.");
    }

    const labels = product.variants.map((variant) => variant.label.trim().toLowerCase());
    if (product.variants.length > 1) {
      if (labels.some((label) => label === "")) {
        add(`Cada ${product.variantName.toLowerCase()} necesita un nombre.`);
      }
      if (new Set(labels).size !== labels.length) {
        add(`Hay dos ${product.variantName.toLowerCase()}s con el mismo nombre.`);
      }
    }
    for (const variant of product.variants) {
      if (variant.image !== undefined && !product.images.includes(variant.image)) {
        add(`La foto de «${variant.label}» ya no está entre las fotos del producto.`);
      }
      if (variant.price !== undefined && (!Number.isInteger(variant.price) || variant.price <= 0)) {
        add(`El precio propio de «${variant.label}» debe ser mayor que 0 (o déjalo vacío para usar el del producto).`);
      }
    }

    // Precio por mayor: cada escalón pide más unidades que el anterior y cuesta menos.
    const wholesaleProblem = wholesaleIssue(product.wholesale ?? [], regularPriceOf(product));
    if (wholesaleProblem !== null) {
      add(wholesaleProblem);
    }
  }

  return issues;
}

/**
 * Convierte un producto del panel al formato del catálogo (deduce miniaturas).
 * @param {Product} product
 * @param {string | undefined} shareImage  Tarjeta para compartir, si se generó.
 * @returns {Record<string, unknown>}
 */
function serializeProduct(product, shareImage) {
  /** @type {Record<string, unknown>} */
  const out = {
    id: product.id,
    slug: product.slug,
    name: product.name.trim(),
    brand: product.brand.trim() === "" ? DEFAULT_BRAND : product.brand.trim(),
    category: product.category,
    price: product.price,
  };
  if (product.compareAt !== undefined) {
    out.compareAt = product.compareAt;
    if (product.saleEndsAt !== undefined) {
      out.saleEndsAt = product.saleEndsAt;
    }
  }
  Object.assign(out, {
    rating: product.rating,
    reviews: product.reviews,
    stock: product.stock,
    createdAt: product.createdAt,
    tags: product.tags,
    description: product.description.trim(),
    specs: product.specs.filter(([term, value]) => term.trim() !== "" && value.trim() !== ""),
    thumbnail: thumbOf(product.images[0]),
  });
  if (product.images.length > 1) {
    out.hoverThumbnail = thumbOf(product.images[1]);
  }
  out.images = product.images;
  if (shareImage !== undefined) {
    // La lee la página /p/<slug> para las vistas previas de WhatsApp y Facebook.
    out.shareImage = shareImage;
  }

  if (product.variants.length > 1) {
    out.variantName = product.variantName;
    out.variants = product.variants.map((variant) => {
      /** @type {Record<string, string | number | boolean>} */
      const v = { id: variant.id, label: variant.label.trim() };
      if (variant.color !== undefined) {
        v.color = variant.color;
      }
      if (variant.image !== undefined) {
        v.image = variant.image;
        v.thumbnail = thumbOf(variant.image);
      }
      // Precio propio y «agotado»: solo se escriben cuando existen, para no engordar el catálogo.
      if (variant.price !== undefined) {
        v.price = variant.price;
      }
      if (variant.soldOut === true) {
        v.soldOut = true;
      }
      return v;
    });
  }
  if (product.wholesale !== undefined && product.wholesale.length > 0) {
    out.wholesale = product.wholesale.map((tier) => ({ minQty: tier.minQty, price: tier.price }));
  }
  // Destacado y oculto: solo se escriben cuando están puestos.
  if (product.featured === true) {
    out.featured = true;
  }
  if (product.hidden === true) {
    out.hidden = true;
  }
  return out;
}

/**
 * JSON completo del catálogo, con formato legible.
 * @param {readonly Product[]} products
 * @param {readonly Category[]} categories
 * @param {ReadonlyMap<string, string>} [shareImages]  id del producto → ruta de su tarjeta para compartir.
 * @param {readonly string[]} [popular]  Ids de los productos más pedidos, en orden (js/admin/stats/popular-products.js).
 * @returns {string}
 */
export function serializeCatalog(products, categories, shareImages = new Map(), popular = []) {
  const productIds = new Set(products.map((product) => product.id));
  // Un producto borrado después de calcular la lista no puede quedarse en ella.
  const stillSold = popular.filter((id) => productIds.has(id));
  /** @type {Record<string, unknown>} */
  const catalog = {
    version: 2,
    currency: "PEN",
    // Sin fecha de guardado: Git ya registra cuándo cambió cada versión, y así
    // el mismo catálogo produce siempre el mismo archivo (publicar sin cambios no genera commits).
    categories,
    products: products.map((product) => serializeProduct(product, shareImages.get(product.id))),
  };
  // Solo si hay datos: una tienda sin pedidos conserva el archivo de siempre.
  if (stillSold.length > 0) {
    catalog.popular = stillSold;
  }
  return `${JSON.stringify(catalog, null, 2)}\n`;
}

/**
 * Todas las rutas de imagen que usa el catálogo: cada foto, su miniatura y su
 * versión para ampliar.
 *
 * La versión para ampliar no existe para todas las fotos (image-store.js).
 * Incluirla siempre es inofensivo: esta lista decide qué fotos nuevas se
 * suben y cuáles de las publicadas se conservan, y nombrar un archivo que no
 * existe no hace ninguna de las dos cosas.
 * @param {readonly Product[]} products
 * @returns {Set<string>}
 */
export function referencedImages(products) {
  /** @type {Set<string>} */
  const paths = new Set();
  /** @param {string} image */
  const addWithSizes = (image) => {
    paths.add(image);
    paths.add(thumbOf(image));
    paths.add(zoomOf(image));
  };
  for (const product of products) {
    for (const image of product.images) {
      addWithSizes(image);
    }
    for (const variant of product.variants) {
      if (variant.image !== undefined) {
        addWithSizes(variant.image);
      }
    }
  }
  return paths;
}

/**
 * Todo lo que debe existir en el repositorio para que la tienda funcione:
 * las fotos de los productos, sus tarjetas para compartir y el QR de Yape.
 * @param {readonly Product[]} products
 * @param {import("../data/store-settings.js").StoreSettings} settings
 * @param {Iterable<string>} [extra]  Otras rutas en uso (las tarjetas para compartir).
 * @returns {Set<string>}
 */
export function referencedFiles(products, settings, extra = []) {
  const paths = referencedImages(products);
  for (const path of extra) {
    paths.add(path);
  }
  if (settings.yape.qr !== null) {
    paths.add(settings.yape.qr);
    paths.add(thumbOf(settings.yape.qr));
  }
  return paths;
}
