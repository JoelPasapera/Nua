// @ts-check

/**
 * @file Páginas de la tienda generadas en el servidor: portada, categoría y producto.
 * Responsabilidad única: tomar index.html y rellenar sus marcas con lo que leen
 * Google y las vistas previas de WhatsApp y Facebook (título, descripción,
 * enlace canónico, Open Graph, datos estructurados) y con lo primero que ve el
 * cliente: encabezado, barra de departamentos, escaparate y primera página de
 * productos.
 *
 * Es mejora progresiva, no un sitio aparte: el cliente recibe la misma tienda
 * ya pintada y, al cargar el JavaScript, cada pieza se sustituye por su versión
 * interactiva, idéntica (server/store-markup.js), así que la página no salta.
 * Funciones puras, sin red: se prueban en Node.
 *
 * Marcas de index.html:
 *   <!-- seo:base -->                      → <base href="/"> en /c/ y /p/
 *   <!-- seo:start --> … <!-- seo:end -->   → bloque de metadatos
 *   <!--ssr:photo-preload-->               → en /p/, la foto de la ficha pedida por adelantado
 *   <!--ssr:departments-->                 → barra de departamentos
 *   <!--ssr:h1--> … <!--/ssr:h1-->          → encabezado principal
 *   <!--ssr:lead--> … <!--/ssr:lead-->      → entradilla
 *   <!--ssr:popular-->                     → fila «Lo más pedido» (data-popular se oculta si no hay datos)
 *   <!--ssr:showcase-->                    → tarjetas del escaparate
 *   <!--ssr:filters-count-->               → n.º de filtros activos del botón «Filtros»
 *   <!--ssr:count-->                       → «38 productos»
 *   <!--ssr:chips-->                       → fichas de los filtros activos
 *   <!--ssr:grid-->                        → tarjetas de producto
 *   <!--ssr:how-to-buy-->                  → bloque «Cómo comprar» (pasos, entregas y pagos)
 *   <!--ssr:footer-->                      → enlaces a las categorías
 * Y dos etiquetas que se ocultan o muestran por su atributo: data-showcase
 * (el escaparate solo se ve sin filtros) y data-active-chips.
 */

import { escapeHtml, fillMarker, setBooleanAttribute } from "./html.js";
import { absoluteUrl, productStructuredData, shareDescription, STORE_NAME } from "./product-page.js";
import { categoryPath, childrenOf, productsIn } from "./catalog-view.js";
import { chipHtml, departmentNavHtml, footerLinksHtml, homeHeadingHtml, howToBuyHtml, popularHtml, productGridHtml, showcaseHtml } from "./store-markup.js";
import { DEFAULT_SETTINGS } from "../js/data/store-settings.js";
import { categoryLead, categoryTitle, homeDescription, homeTitle, productTitle } from "../js/domain/seo-text.js";
import { isSoldOut } from "../js/domain/availability.js";
import { shownPrice } from "../js/domain/line-price.js";
import { openingPhoto } from "../js/domain/product-photos.js";
import { firstPage } from "../js/domain/storefront.js";
import { PAGE_SIZE } from "../js/data/commerce-rules.js";
import { pluralize } from "../js/lib/format.js";

/** @typedef {import("./catalog-view.js").CatalogView} CatalogView */
/** @typedef {import("../js/types.js").Product} Product */
/** @typedef {import("../js/types.js").Category} Category */
/** @typedef {import("../js/data/store-settings.js").StoreSettings} StoreSettings */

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
 * @property {string} [openingPhoto]  Foto que se verá nada más cargar el JavaScript (la de la ficha): se pide por adelantado.
 */

/**
 * Lo que se ve en la página antes de que cargue el JavaScript.
 * @typedef {Object} PageBody
 * @property {string | null} heading     Texto del h1; null pone el titular de la portada (el de los datos de la tienda).
 * @property {string | null} lead        Entradilla; null pone la presentación de la portada.
 * @property {readonly Product[]} products  Tarjetas de la cuadrícula, ya en orden.
 * @property {number | null} total       Productos que cuenta la barra («38 productos»); null la deja vacía.
 * @property {string} categoryId         Categoría filtrada ("" en la portada y en un producto).
 */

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
 * Rellena index.html con los datos de una página.
 * @param {string} template   index.html tal como está publicado.
 * @param {PageMeta} meta
 * @param {PageBody} body
 * @param {CatalogView} view
 * @param {boolean} needsBase  true en /c/ y /p/: las rutas relativas deben partir de la raíz.
 * @param {StoreSettings} [store]  Datos de la tienda (data/tienda.json); por defecto, los de fábrica.
 * @returns {string}
 */
export function renderPage(template, meta, body, view, needsBase, store = DEFAULT_SETTINGS) {
  const { repository } = view;
  const filtering = body.categoryId !== "";
  const activeDepartment = filtering ? repository.departmentOf(body.categoryId) ?? "" : "";

  let html = fillMarker(template, "<!-- seo:base -->", needsBase ? '<base href="/">' : "");
  html = replaceBetween(html, "<!-- seo:start -->", "<!-- seo:end -->", buildHeadBlock(meta));
  // Con prioridad alta, como la pedirá la ficha: así el navegador reutiliza esta descarga.
  const photoPreload = meta.openingPhoto === undefined ? "" : `<link rel="preload" as="image" href="${escapeHtml(meta.openingPhoto)}" fetchpriority="high">`;
  html = fillMarker(html, "<!--ssr:photo-preload-->", photoPreload);
  html = fillMarker(html, "<!--ssr:departments-->", departmentNavHtml(repository, activeDepartment));
  // Sin encabezado propio (la portada) va el titular que la tienda escribió en sus datos,
  // igual que lo pinta js/ui/page-meta.js.
  const heading = body.heading === null ? homeHeadingHtml(store.home) : escapeHtml(body.heading);
  html = replaceBetween(html, "<!--ssr:h1-->", "<!--/ssr:h1-->", heading);
  html = replaceBetween(html, "<!--ssr:lead-->", "<!--/ssr:lead-->", escapeHtml(body.lead ?? store.home.lead));

  // El escaparate solo se ve sin filtros, igual que en la tienda (js/ui/department-showcase.js).
  const showcaseVisible = !filtering;
  html = fillMarker(html, "<!--ssr:showcase-->", showcaseHtml(repository, showcaseVisible));
  html = setBooleanAttribute(html, "data-showcase", "hidden", filtering);
  // «Lo más pedido» va dentro del escaparate: sin datos de pedidos, su bloque queda oculto.
  const popular = popularHtml(repository, showcaseVisible);
  html = fillMarker(html, "<!--ssr:popular-->", popular);
  html = setBooleanAttribute(html, "data-popular", "hidden", popular === "");

  // Con una categoría elegida, la barra muestra su ficha y el botón «Filtros» cuenta uno.
  const chips = filtering ? chipHtml(repository.categoryPath(body.categoryId).join(" › ")) : "";
  html = fillMarker(html, "<!--ssr:chips-->", chips);
  html = setBooleanAttribute(html, "data-active-chips", "hidden", !filtering);
  html = fillMarker(html, "<!--ssr:filters-count-->", filtering ? "(1)" : "");

  html = fillMarker(html, "<!--ssr:count-->", body.total === null ? "" : escapeHtml(pluralize(body.total, "producto", "productos")));
  html = fillMarker(html, "<!--ssr:grid-->", productGridHtml(body.products, repository, showcaseVisible));
  html = fillMarker(html, "<!--ssr:how-to-buy-->", howToBuyHtml(store));
  html = fillMarker(html, "<!--ssr:footer-->", footerLinksHtml(repository));
  return html;
}

/**
 * La plantilla sin rellenar, lista para servir si construir una página falla:
 * el cliente recibe la tienda de siempre (el JavaScript dibuja todo) y solo se
 * pierden, esa vez, los datos para buscadores.
 * @param {string} template
 * @param {boolean} needsBase  true en /c/ y /p/.
 * @returns {string}
 */
export function plainPage(template, needsBase) {
  return fillMarker(template, "<!-- seo:base -->", needsBase ? '<base href="/">' : "");
}

/* ------------------------------ Datos estructurados ------------------------------ */

/**
 * La tienda como organización (logo, contacto, país).
 * @param {string} origin
 * @param {StoreContact} contact
 * @param {string} [description]  Cómo se presenta la tienda; por defecto, la descripción de fábrica.
 * @returns {Record<string, unknown>}
 */
export function storeStructuredData(origin, contact, description = homeDescription(DEFAULT_SETTINGS.home)) {
  // Solo propiedades que schema.org define para una organización: las de un
  // local físico (monedas y medios de pago aceptados) las rechazan los validadores.
  /** @type {Record<string, unknown>} */
  const data = {
    "@context": "https://schema.org",
    "@type": "OnlineStore",
    "@id": `${origin}/#tienda`,
    name: STORE_NAME,
    url: `${origin}/`,
    logo: absoluteUrl(origin, "assets/img/logo-nua.png"),
    image: absoluteUrl(origin, "assets/img/compartir-tienda.jpg"),
    description,
    areaServed: { "@type": "Country", name: "Perú" },
    address: { "@type": "PostalAddress", addressLocality: "Lima", addressCountry: "PE" },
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
 * @param {readonly Category[]} path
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
 * Lista de productos de la página (los que se ven, en su orden).
 * @param {string} origin
 * @param {readonly Product[]} shown   Productos de la primera página.
 * @param {number} total               Cuántos hay en total en esa lista.
 * @returns {Record<string, unknown>}
 */
function itemListStructuredData(origin, shown, total) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    numberOfItems: total,
    itemListElement: shown.map((product, index) => ({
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
 * Portada: la misma primera página que abre la tienda (js/domain/storefront.js).
 * @param {string} template
 * @param {CatalogView} view
 * @param {string} origin
 * @param {StoreContact} contact
 * @param {StoreSettings} [store]  Datos de la tienda, para el bloque «Cómo comprar».
 * @returns {string}
 */
export function buildHomePage(template, view, origin, contact, store) {
  const page = firstPage(view.repository);
  // Título y descripción salen del texto de portada que la tienda escribió en sus datos.
  const home = (store ?? DEFAULT_SETTINGS).home;
  const description = homeDescription(home);
  /** @type {PageMeta} */
  const meta = {
    title: homeTitle(home),
    description,
    canonical: `${origin}/`,
    ogType: "website",
    image: storeImage(origin, `${STORE_NAME}, productos de aseo personal`),
    jsonLd: [storeStructuredData(origin, contact, description), websiteStructuredData(origin), itemListStructuredData(origin, page.items, page.total)],
  };
  // Google Search Console busca su etiqueta en la portada para comprobar de quién es la tienda.
  const verification = store === undefined ? "" : store.site.googleVerification;
  if (verification !== "") {
    meta.extraHead = `<meta name="google-site-verification" content="${escapeHtml(verification)}">`;
  }
  return renderPage(template, meta, { heading: null, lead: null, products: page.items, total: page.total, categoryId: "" }, view, false, store);
}

/**
 * Página de una categoría (/c/<id>). null si la categoría no existe o está vacía.
 * @param {string} template
 * @param {CatalogView} view
 * @param {string} categoryId
 * @param {string} origin
 * @param {StoreSettings} [store]  Datos de la tienda, para el bloque «Cómo comprar».
 * @returns {string | null}
 */
export function buildCategoryPage(template, view, categoryId, origin, store) {
  const category = view.byId.get(categoryId);
  if (category === undefined) {
    return null;
  }
  const all = productsIn(view, categoryId);
  if (all.length === 0) {
    return null;
  }
  // La primera página, en el mismo orden que mostrará la tienda con esa categoría elegida.
  const page = firstPage(view.repository, categoryId);
  const lead = categoryLead({
    name: category.name,
    count: all.length,
    children: childrenOf(view, categoryId).map((child) => child.name),
    minPrice: Math.min(...all.map((product) => shownPrice(product).cents)),
  });
  const url = `${origin}/c/${encodeURIComponent(categoryId)}`;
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
      breadcrumbStructuredData(origin, categoryPath(view, categoryId)),
      itemListStructuredData(origin, page.items, page.total),
    ],
  };
  return renderPage(template, meta, { heading: category.name, lead, products: page.items, total: page.total, categoryId }, view, true, store);
}

/**
 * Tipo de imagen por extensión. Las fotos que procesa el panel son WebP; un
 * catálogo editado a mano puede traer otras, y no deben anunciarse como WebP.
 */
const IMAGE_TYPES = new Map([
  ["webp", "image/webp"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["png", "image/png"],
  ["avif", "image/avif"],
]);

/**
 * @param {string} path  "assets/productos/jabon/a.webp"
 * @returns {string}     "image/webp"
 */
export function imageType(path) {
  const extension = /\.([a-z0-9]+)$/i.exec(path)?.[1].toLowerCase() ?? "";
  return IMAGE_TYPES.get(extension) ?? "image/webp";
}

/**
 * Imagen para compartir un producto: la tarjeta de 1200×630 que genera el panel
 * al publicar; si no hay (o su oferta venció), la foto del producto.
 * @param {Product} product
 * @param {CatalogView} view
 * @param {string} origin
 * @returns {OgImage}
 */
function productImage(product, view, origin) {
  const shareImage = view.shareImages.get(product.slug);
  if (shareImage !== undefined) {
    return { url: absoluteUrl(origin, shareImage), width: 1200, height: 630, type: "image/jpeg", alt: product.name };
  }
  // 800×800 es el tamaño con el que el panel guarda las fotos (js/admin/image-processor.js).
  const photo = product.images[0];
  return { url: absoluteUrl(origin, photo), width: 800, height: 800, type: imageType(photo), alt: product.name };
}

/**
 * Página de un producto (/p/<slug>). null si no existe.
 * Debajo van el producto y los de su mismo departamento: enlaces internos para
 * Google y sugerencias para quien llega desde un enlace compartido. Al cargar,
 * la tienda abre la ficha del producto encima.
 * @param {string} template
 * @param {CatalogView} view
 * @param {string} slug
 * @param {string} origin
 * @param {StoreSettings} [store]  Datos de la tienda, para el bloque «Cómo comprar».
 * @returns {string | null}
 */
export function buildProductPage(template, view, slug, origin, store) {
  const product = view.repository.bySlug.get(slug);
  if (product === undefined) {
    return null;
  }
  const url = `${origin}/p/${encodeURIComponent(product.slug)}`;
  const path = categoryPath(view, product.category);
  const department = path[0];
  const related = department === undefined
    ? []
    : productsIn(view, department.id).filter((item) => item.slug !== product.slug);

  // El precio que se anuncia: el más bajo de sus variantes.
  const price = (shownPrice(product).cents / 100).toFixed(2);
  /** @type {PageMeta} */
  const meta = {
    title: productTitle(product),
    description: shareDescription(product),
    canonical: url,
    ogType: "product",
    image: productImage(product, view, origin),
    extraHead: `<meta property="product:price:amount" content="${price}">\n  <meta property="product:price:currency" content="PEN">`
      + `\n  <meta property="product:availability" content="${isSoldOut(product) ? "out of stock" : "in stock"}">`,
    // La foto con la que se abrirá la ficha: cuando el JavaScript la muestre, ya estará descargada.
    openingPhoto: openingPhoto(product),
    jsonLd: [
      productStructuredData(product, origin, path.map((category) => category.name).join(" › ") || undefined),
      breadcrumbStructuredData(origin, path, { name: product.name, url }),
    ],
  };
  // La barra de la tienda contará todo el catálogo (se abre sin filtros, con la ficha encima).
  const body = {
    heading: product.name,
    lead: shareDescription(product),
    products: [product, ...related].slice(0, PAGE_SIZE),
    total: view.products.length,
    categoryId: "",
  };
  return renderPage(template, meta, body, view, true, store);
}
