// @ts-check

/**
 * @file Páginas de la tienda generadas en el servidor: portada, categoría y producto.
 * Responsabilidad única: tomar index.html y rellenar sus marcas con lo que leen
 * Google y las vistas previas de WhatsApp y Facebook: título, descripción,
 * enlace canónico, Open Graph, datos estructurados (schema.org), el encabezado
 * y una primera versión de la cuadrícula de productos con enlaces reales.
 *
 * Es mejora progresiva, no un sitio aparte: el cliente recibe la misma tienda,
 * y al cargar el JavaScript la cuadrícula se vuelve a dibujar con filtros,
 * carrito y fichas. Funciones puras, sin red: se prueban en Node.
 *
 * Marcas de index.html:
 *   <!-- seo:base -->                     → <base href="/"> en /c/ y /p/
 *   <!-- seo:start --> … <!-- seo:end -->  → bloque de metadatos
 *   <!--ssr:h1--> … <!--/ssr:h1-->         → encabezado principal
 *   <!--ssr:lead--> … <!--/ssr:lead-->     → entradilla
 *   <!--ssr:grid-->                        → tarjetas de producto
 *   <!--ssr:footer-->                      → enlaces a las categorías
 */

import { escapeHtml, absoluteUrl, productStructuredData, shareDescription, soles, STORE_NAME } from "./product-page.js";
import { categoryPath, childrenOf, departments, productsIn } from "./catalog-view.js";
import { HOME_DESCRIPTION, HOME_TITLE, categoryLead, categoryTitle, productTitle } from "../js/domain/seo-text.js";

/** @typedef {import("./catalog-view.js").CatalogView} CatalogView */
/** @typedef {import("./catalog-view.js").ServerCategory} ServerCategory */
/** @typedef {import("./product-page.js").RawProduct} RawProduct */

/**
 * Datos de contacto que aparecen en los datos de la tienda (de data/tienda.json).
 * @typedef {Object} StoreContact
 * @property {string} [whatsapp]  "51916669004"
 */

/**
 * @typedef {Object} OgImage
 * @property {string} url
 * @property {number} width
 * @property {number} height
 * @property {string} type
 * @property {string} alt
 */

/**
 * @typedef {Object} PageMeta
 * @property {string} title
 * @property {string} description
 * @property {string} canonical
 * @property {"website" | "product"} ogType
 * @property {OgImage} image
 * @property {Record<string, unknown>[]} jsonLd
 * @property {string} [extraHead]  Metas adicionales ya escapadas (precio del producto).
 */

/**
 * @typedef {Object} PageBody
 * @property {string | null} heading   Texto del h1; null deja el de la portada.
 * @property {string | null} lead      Entradilla; null deja la de la portada.
 * @property {RawProduct[]} products   Tarjetas iniciales de la cuadrícula.
 */

/** Cuántas tarjetas se dibujan en el servidor (el resto llega con el JavaScript). */
const SSR_CARDS = 24;

/**
 * Sustituye lo que hay entre dos marcas (las marcas se conservan).
 * Si faltan, devuelve el HTML tal cual: una plantilla vieja no rompe la página.
 * @param {string} html
 * @param {string} start
 * @param {string} end
 * @param {string} content
 * @returns {string}
 */
export function replaceBetween(html, start, end, content) {
  const from = html.indexOf(start);
  const to = from === -1 ? -1 : html.indexOf(end, from + start.length);
  if (from === -1 || to === -1) {
    return html;
  }
  return html.slice(0, from + start.length) + content + html.slice(to);
}

/**
 * JSON dentro de <script>: "</" cerraría la etiqueta, así que se escapa.
 * @param {unknown} data
 * @returns {string}
 */
function scriptJson(data) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/**
 * Bloque de metadatos del <head>.
 * @param {PageMeta} meta
 * @returns {string}
 */
export function buildHeadBlock(meta) {
  const e = escapeHtml;
  const lines = [
    `<title>${e(meta.title)}</title>`,
    `<meta name="description" content="${e(meta.description)}">`,
    `<link rel="canonical" href="${e(meta.canonical)}">`,
    `<meta name="robots" content="index, follow, max-image-preview:large">`,
    `<meta property="og:site_name" content="${STORE_NAME}">`,
    `<meta property="og:locale" content="es_PE">`,
    `<meta property="og:type" content="${meta.ogType}">`,
    `<meta property="og:title" content="${e(meta.title)}">`,
    `<meta property="og:description" content="${e(meta.description)}">`,
    `<meta property="og:url" content="${e(meta.canonical)}">`,
    `<meta property="og:image" content="${e(meta.image.url)}">`,
    `<meta property="og:image:secure_url" content="${e(meta.image.url)}">`,
    `<meta property="og:image:type" content="${e(meta.image.type)}">`,
    `<meta property="og:image:width" content="${meta.image.width}">`,
    `<meta property="og:image:height" content="${meta.image.height}">`,
    `<meta property="og:image:alt" content="${e(meta.image.alt)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
  ];
  if (meta.extraHead !== undefined) {
    lines.push(meta.extraHead);
  }
  for (const data of meta.jsonLd) {
    lines.push(`<script type="application/ld+json">${scriptJson(data)}</script>`);
  }
  return `\n  ${lines.join("\n  ")}\n  `;
}

/**
 * Tarjeta de producto mínima con enlace real (el JavaScript la reemplaza).
 * @param {RawProduct} product
 * @param {boolean} eager  Las primeras fotos se cargan enseguida (mejora el LCP).
 * @returns {string}
 */
export function productCardHtml(product, eager) {
  const e = escapeHtml;
  const href = `/p/${encodeURIComponent(product.slug)}`;
  const photo = product.thumbnail ?? product.images?.[0];
  const image = photo === undefined
    ? ""
    : `<a class="product-card__media" href="${e(href)}" tabindex="-1" aria-hidden="true"><img src="/${e(photo.replace(/^\/+/, ""))}" alt="" width="360" height="360"${eager ? "" : ' loading="lazy"'} decoding="async"></a>`;
  const description = (product.description ?? "").trim().split(/(?<=[.!?])\s/)[0];
  const sale = product.compareAt !== undefined && product.compareAt > product.price
    ? ` <s>${e(soles(product.compareAt))}</s>`
    : "";
  const stock = product.stock > 0 ? "" : " · Agotado";
  return `<li class="product-card"><article class="product-card__inner">${image}<div class="product-card__body">`
    + `<h3 class="product-card__title"><a class="product-card__link" href="${e(href)}">${e(product.name)}</a></h3>`
    + (description === "" ? "" : `<p class="product-card__desc">${e(description)}</p>`)
    + `<p class="product-card__price mono">${e(soles(product.price))}${sale}${stock}</p>`
    + `</div></article></li>`;
}

/**
 * Enlaces del pie a cada departamento.
 * @param {CatalogView} view
 * @returns {string}
 */
export function footerLinksHtml(view) {
  return departments(view)
    .map((department) => `<a href="/c/${encodeURIComponent(department.id)}">${escapeHtml(department.name)}</a>`)
    .join("");
}

/**
 * Rellena index.html con los datos de una página.
 * @param {string} template   index.html tal como está publicado.
 * @param {PageMeta} meta
 * @param {PageBody} body
 * @param {CatalogView} view
 * @param {boolean} needsBase  true en /c/ y /p/: las rutas relativas deben partir de la raíz.
 * @returns {string}
 */
export function renderPage(template, meta, body, view, needsBase) {
  let html = template.replace("<!-- seo:base -->", needsBase ? '<base href="/">' : "");
  html = replaceBetween(html, "<!-- seo:start -->", "<!-- seo:end -->", buildHeadBlock(meta));
  if (body.heading !== null) {
    html = replaceBetween(html, "<!--ssr:h1-->", "<!--/ssr:h1-->", escapeHtml(body.heading));
  }
  if (body.lead !== null) {
    html = replaceBetween(html, "<!--ssr:lead-->", "<!--/ssr:lead-->", escapeHtml(body.lead));
  }
  const cards = body.products.slice(0, SSR_CARDS).map((product, index) => productCardHtml(product, index < 4)).join("");
  html = html.replace("<!--ssr:grid-->", cards);
  html = html.replace("<!--ssr:footer-->", footerLinksHtml(view));
  return html;
}

/* ------------------------------ Datos estructurados ------------------------------ */

/**
 * La tienda como organización (logo, contacto, país).
 * @param {string} origin
 * @param {StoreContact} contact
 * @returns {Record<string, unknown>}
 */
export function storeStructuredData(origin, contact) {
  /** @type {Record<string, unknown>} */
  const data = {
    "@context": "https://schema.org",
    "@type": "OnlineStore",
    "@id": `${origin}/#tienda`,
    name: STORE_NAME,
    url: `${origin}/`,
    logo: absoluteUrl(origin, "assets/img/logo-nua.png"),
    image: absoluteUrl(origin, "assets/img/compartir-tienda.jpg"),
    description: HOME_DESCRIPTION,
    areaServed: { "@type": "Country", name: "Perú" },
    address: { "@type": "PostalAddress", addressLocality: "Lima", addressCountry: "PE" },
    currenciesAccepted: "PEN",
    paymentAccepted: "Yape, tarjeta de crédito, tarjeta de débito",
  };
  if (contact.whatsapp !== undefined && /^\d{8,15}$/.test(contact.whatsapp)) {
    data.contactPoint = {
      "@type": "ContactPoint",
      contactType: "customer service",
      telephone: `+${contact.whatsapp}`,
      availableLanguage: "es",
    };
  }
  return data;
}

/**
 * El sitio web (nombre que Google muestra en los resultados).
 * @param {string} origin
 * @returns {Record<string, unknown>}
 */
function websiteStructuredData(origin) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: STORE_NAME,
    url: `${origin}/`,
    inLanguage: "es-PE",
    publisher: { "@id": `${origin}/#tienda` },
  };
}

/**
 * Migas de pan: Inicio › Departamento › Subcategoría › (Producto).
 * @param {string} origin
 * @param {ServerCategory[]} path
 * @param {{ name: string, url: string }} [last]
 * @returns {Record<string, unknown>}
 */
export function breadcrumbStructuredData(origin, path, last) {
  const items = [{ name: "Inicio", url: `${origin}/` }];
  for (const category of path) {
    items.push({ name: category.name, url: `${origin}/c/${encodeURIComponent(category.id)}` });
  }
  if (last !== undefined) {
    items.push(last);
  }
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, item: item.url })),
  };
}

/**
 * Lista de productos (para la portada y las categorías).
 * @param {string} origin
 * @param {RawProduct[]} products
 * @returns {Record<string, unknown>}
 */
function itemListStructuredData(origin, products) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    numberOfItems: products.length,
    itemListElement: products.slice(0, SSR_CARDS).map((product, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: `${origin}/p/${encodeURIComponent(product.slug)}`,
      name: product.name,
    })),
  };
}

/**
 * Imagen para compartir la tienda (JPEG de 1200×630).
 * @param {string} origin
 * @param {string} alt
 * @returns {OgImage}
 */
function storeImage(origin, alt) {
  return { url: absoluteUrl(origin, "assets/img/compartir-tienda.jpg"), width: 1200, height: 630, type: "image/jpeg", alt };
}

/* ------------------------------------ Páginas ------------------------------------ */

/**
 * Productos en el orden de la portada: primero los que hay en stock.
 * @param {RawProduct[]} products
 * @returns {RawProduct[]}
 */
function inStockFirst(products) {
  return [...products].sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0));
}

/**
 * Portada.
 * @param {string} template
 * @param {CatalogView} view
 * @param {string} origin
 * @param {StoreContact} contact
 * @returns {string}
 */
export function buildHomePage(template, view, origin, contact) {
  const products = inStockFirst(view.products);
  /** @type {PageMeta} */
  const meta = {
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    canonical: `${origin}/`,
    ogType: "website",
    image: storeImage(origin, `${STORE_NAME}, productos de aseo personal`),
    jsonLd: [storeStructuredData(origin, contact), websiteStructuredData(origin), itemListStructuredData(origin, products)],
  };
  return renderPage(template, meta, { heading: null, lead: null, products }, view, false);
}

/**
 * Página de una categoría (/c/<id>). null si la categoría no existe o está vacía.
 * @param {string} template
 * @param {CatalogView} view
 * @param {string} categoryId
 * @param {string} origin
 * @returns {string | null}
 */
export function buildCategoryPage(template, view, categoryId, origin) {
  const category = view.byId.get(categoryId);
  if (category === undefined) {
    return null;
  }
  const products = inStockFirst(productsIn(view, categoryId));
  if (products.length === 0) {
    return null;
  }
  const prices = products.map((product) => product.price);
  const lead = categoryLead({
    name: category.name,
    count: products.length,
    children: childrenOf(view, categoryId).map((child) => child.name),
    minPrice: Math.min(...prices),
  });
  const url = `${origin}/c/${encodeURIComponent(categoryId)}`;
  const path = categoryPath(view, categoryId);
  const title = categoryTitle(category.name);

  /** @type {PageMeta} */
  const meta = {
    title,
    description: lead,
    canonical: url,
    ogType: "website",
    image: storeImage(origin, category.name),
    jsonLd: [
      { "@context": "https://schema.org", "@type": "CollectionPage", name: title, url, description: lead, isPartOf: { "@id": `${origin}/#tienda` } },
      breadcrumbStructuredData(origin, path),
      itemListStructuredData(origin, products),
    ],
  };
  return renderPage(template, meta, { heading: category.name, lead, products }, view, true);
}

/**
 * Imagen para compartir un producto: la tarjeta de 1200×630 que genera el panel
 * al publicar; si no hay, la foto del producto; si tampoco, la de la tienda.
 * @param {RawProduct} product
 * @param {string} origin
 * @returns {OgImage}
 */
function productImage(product, origin) {
  if (product.shareImage !== undefined) {
    return { url: absoluteUrl(origin, product.shareImage), width: 1200, height: 630, type: "image/jpeg", alt: product.name };
  }
  const photo = product.images?.[0];
  if (photo !== undefined) {
    return { url: absoluteUrl(origin, photo), width: 800, height: 800, type: "image/webp", alt: product.name };
  }
  return storeImage(origin, product.name);
}

/**
 * Página de un producto (/p/<slug>). null si no existe.
 * Debajo van los productos de la misma categoría: enlaces internos para Google
 * y sugerencias para quien llega desde un enlace compartido.
 * @param {string} template
 * @param {CatalogView} view
 * @param {string} slug
 * @param {string} origin
 * @returns {string | null}
 */
export function buildProductPage(template, view, slug, origin) {
  const product = view.products.find((item) => item.slug === slug);
  if (product === undefined) {
    return null;
  }
  const url = `${origin}/p/${encodeURIComponent(product.slug)}`;
  const path = product.category === undefined ? [] : categoryPath(view, product.category);
  const department = path[0];
  const related = department === undefined
    ? []
    : productsIn(view, department.id).filter((item) => item.slug !== product.slug);

  const image = productImage(product, origin);

  const price = (product.price / 100).toFixed(2);
  /** @type {PageMeta} */
  const meta = {
    title: productTitle(product.name, product.price),
    description: shareDescription(product),
    canonical: url,
    ogType: "product",
    image,
    extraHead: `<meta property="product:price:amount" content="${price}">\n  <meta property="product:price:currency" content="PEN">`
      + `\n  <meta property="product:availability" content="${product.stock > 0 ? "in stock" : "out of stock"}">`,
    jsonLd: [
      productStructuredData(product, origin, path.map((category) => category.name).join(" › ") || undefined),
      breadcrumbStructuredData(origin, path, { name: product.name, url }),
    ],
  };
  return renderPage(template, meta, { heading: product.name, lead: shareDescription(product), products: [product, ...related] }, view, true);
}
