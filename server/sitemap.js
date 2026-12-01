// @ts-check

/**
 * @file Mapa del sitio para buscadores (/sitemap.xml).
 * Responsabilidad única: listar la portada, cada categoría con productos y cada
 * producto con sus fotos (extensión de imágenes de Google), para que se
 * descubran y aparezcan también en Google Imágenes.
 */

import { escapeHtml } from "./html.js";
import { absoluteUrl } from "./product-page.js";
import { indexableCategories } from "./catalog-view.js";

/** @typedef {import("./catalog-view.js").CatalogView} CatalogView */

/**
 * @param {CatalogView} view
 * @param {string} origin
 * @returns {string}
 */
export function buildSitemap(view, origin) {
  const e = escapeHtml;
  /** @type {string[]} */
  const entries = [`  <url><loc>${e(origin)}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`];

  for (const category of indexableCategories(view)) {
    const priority = category.parent === undefined ? "0.8" : "0.7";
    entries.push(`  <url><loc>${e(`${origin}/c/${encodeURIComponent(category.id)}`)}</loc><changefreq>weekly</changefreq><priority>${priority}</priority></url>`);
  }

  for (const product of view.products) {
    const images = product.images
      .map((image) => `<image:image><image:loc>${e(absoluteUrl(origin, image))}</image:loc></image:image>`)
      .join("");
    entries.push(`  <url><loc>${e(`${origin}/p/${encodeURIComponent(product.slug)}`)}</loc><priority>0.6</priority>${images}</url>`);
  }

  entries.push(`  <url><loc>${e(origin)}/libro-de-reclamaciones</loc><changefreq>yearly</changefreq><priority>0.2</priority></url>`);
  entries.push(`  <url><loc>${e(origin)}/privacidad</loc><changefreq>yearly</changefreq><priority>0.2</priority></url>`);

  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'
    + `${entries.join("\n")}\n</urlset>\n`;
}
