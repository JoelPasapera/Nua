// @ts-check

/**
 * @file Exportar el catálogo.
 * Responsabilidad única: elegir qué productos entran, distribuirlos, dibujar
 * cada página y entregar el resultado como un PDF (con enlaces) o como
 * imágenes JPEG para estados y publicaciones (en un ZIP si son varias).
 */

import { isSoldOut } from "../../domain/availability.js";
import { limaDate } from "../../domain/lima-date.js";
import { productFamily } from "./catalog-families.js";
import { PDF_A4, SOCIAL_4X5, paginate } from "./catalog-layout.js";
import { renderCatalogPage } from "./catalog-renderer.js";
import { A4, createPdf } from "./pdf-writer.js";
import { createZip } from "../zip-writer.js";

/** @typedef {import("../../types.js").Product} Product */
/** @typedef {import("../../types.js").Category} Category */
/** @typedef {import("./catalog-layout.js").Group<Product>} ProductGroup */

/**
 * @typedef {Object} ExportOptions
 * @property {readonly Product[]} products
 * @property {readonly Category[]} categories
 * @property {"pdf" | "imagenes"} format
 * @property {ReadonlySet<string>} departmentIds  Departamentos que entran.
 * @property {boolean} includeSoldOut
 * @property {boolean} showTypes  Enseñar los tipos de cada producto uno por uno, con su foto.
 * @property {string} whatsapp
 * @property {(done: number, total: number) => void} [onProgress]
 */

/**
 * @typedef {Object} ExportResult
 * @property {Blob} blob
 * @property {string} filename
 * @property {number} pages
 * @property {number} products
 */

const MONTHS = Object.freeze([
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]);

const JPEG_QUALITY = 0.85;

/** Dirección pública de la tienda: la del propio sitio, salvo en local. */
const PUBLIC_SITE = "https://nua-oficial.pages.dev";

/** @returns {string} */
export function publicSiteUrl() {
  const isLocal = location.protocol !== "https:" || ["localhost", "127.0.0.1"].includes(location.hostname);
  return isLocal ? PUBLIC_SITE : location.origin;
}

/**
 * Agrupa los productos por departamento, en el orden de las categorías.
 * Un producto de una subcategoría va con su departamento.
 * @param {readonly Product[]} products
 * @param {readonly Category[]} categories
 * @param {ReadonlySet<string>} departmentIds
 * @param {boolean} includeSoldOut
 * @returns {ProductGroup[]}
 */
export function groupByDepartment(products, categories, departmentIds, includeSoldOut) {
  const parentOf = new Map(categories.map((category) => [category.id, category.parent ?? category.id]));
  return categories
    .filter((category) => category.parent === undefined && departmentIds.has(category.id))
    .map((department) => ({
      title: department.name,
      items: products.filter((product) =>
        parentOf.get(product.category) === department.id &&
        product.hidden !== true &&
        product.images.length > 0 &&
        (includeSoldOut || !isSoldOut(product))),
    }))
    .filter((group) => group.items.length > 0);
}

/**
 * @param {HTMLCanvasElement} canvas
 * @returns {Promise<Blob>}
 */
function toJpeg(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(new Error("No se pudo crear la imagen de la página."));
      } else {
        resolve(blob);
      }
    }, "image/jpeg", JPEG_QUALITY);
  });
}

/**
 * @param {ExportOptions} options
 * @returns {Promise<ExportResult>}
 */
export async function exportCatalog(options) {
  const spec = options.format === "pdf" ? PDF_A4 : SOCIAL_4X5;
  const groups = groupByDepartment(options.products, options.categories, options.departmentIds, options.includeSoldOut);
  const productCount = groups.reduce((sum, group) => sum + group.items.length, 0);
  if (productCount === 0) {
    throw new Error("No hay productos para exportar con esas opciones.");
  }

  // Un producto con tipos (cada uno con su foto) va como familia: él y, a su lado, todos sus tipos.
  // Se decide una vez por producto: lo consultan la distribución y, después, el dibujo de cada página.
  const familyOptions = { showTypes: options.showTypes, includeSoldOut: options.includeSoldOut };
  const families = new Map(groups.flatMap((group) => group.items).map((product) => [product.id, productFamily(product, familyOptions)]));
  /**
   * @param {Product} product
   * @returns {import("./catalog-families.js").ProductFamily | null}
   */
  const familyOf = (product) => families.get(product.id) ?? null;

  const pages = paginate(groups, spec, (product) => {
    const family = familyOf(product);
    if (family === null) {
      return null;
    }
    return { members: family.members.length, priced: family.priced };
  });
  const now = new Date();
  const dateLabel = `${MONTHS[now.getMonth()]} de ${now.getFullYear()}`;
  // La fecha del nombre del archivo es la de Lima: pasadas las 7 p. m., la de UTC ya es la de mañana.
  const stamp = limaDate(now);
  const siteUrl = publicSiteUrl();

  /** @type {Array<{ jpeg: Blob, links: import("./pdf-writer.js").PdfLink[] }>} */
  const rendered = [];
  for (let index = 0; index < pages.length; index += 1) {
    options.onProgress?.(index + 1, pages.length);
    const { canvas, links } = await renderCatalogPage(pages[index], spec, {
      pageNumber: index + 1,
      pageCount: pages.length,
      dateLabel,
      siteUrl,
      whatsapp: options.whatsapp,
      familyOf,
    });
    rendered.push({ jpeg: await toJpeg(canvas), links });
  }

  if (options.format === "pdf") {
    const pdfPages = await Promise.all(rendered.map(async (page) => ({
      jpeg: new Uint8Array(await page.jpeg.arrayBuffer()),
      pixelWidth: spec.width,
      pixelHeight: spec.height,
      links: page.links,
    })));
    const bytes = createPdf(pdfPages, { pageWidthPt: A4.widthPt, pageHeightPt: A4.heightPt, title: `Catálogo Núa · ${dateLabel}` });
    return {
      blob: new Blob([bytes], { type: "application/pdf" }),
      filename: `catalogo-nua-${stamp}.pdf`,
      pages: pages.length,
      products: productCount,
    };
  }

  if (rendered.length === 1) {
    return { blob: rendered[0].jpeg, filename: `catalogo-nua-${stamp}.jpg`, pages: 1, products: productCount };
  }
  const zip = await createZip(rendered.map((page, index) => ({
    path: `catalogo-nua-${stamp}-${String(index + 1).padStart(2, "0")}.jpg`,
    data: page.jpeg,
  })));
  return { blob: zip, filename: `catalogo-nua-${stamp}-imagenes.zip`, pages: pages.length, products: productCount };
}
