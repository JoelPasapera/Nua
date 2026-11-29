// @ts-check

/**
 * @file Página para compartir un producto (/p/<slug>).
 * Responsabilidad única: armar el HTML con los datos que leen WhatsApp,
 * Facebook y Google (Open Graph y datos estructurados de producto), más un
 * contenido mínimo legible, y llevar al cliente a la ficha dentro de la tienda.
 * Funciones puras, sin red: se prueban en Node.
 *
 * Por qué hace falta: la tienda arma sus fichas con JavaScript, y los robots
 * que generan las vistas previas no ejecutan JavaScript. Esta página sí trae
 * el nombre, el precio y la foto en el HTML.
 */

/**
 * Producto tal como está en data/catalogo.json (solo lo que se usa aquí).
 * @typedef {Object} RawProduct
 * @property {string} slug
 * @property {string} name
 * @property {number} price        Céntimos.
 * @property {number} [compareAt]  Céntimos (precio anterior).
 * @property {number} stock
 * @property {string} [description]
 * @property {string} [brand]
 * @property {string[]} [images]
 * @property {string} [shareImage] Tarjeta JPEG de 1200×630 que genera el panel al publicar.
 */

const STORE_NAME = "Núa";

/** Caracteres con significado en HTML, y sus entidades. */
const HTML_ESCAPES = /** @type {const} */ ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" });

/**
 * @param {string} text
 * @returns {string}
 */
export function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[/** @type {keyof typeof HTML_ESCAPES} */ (char)]);
}

/**
 * "S/ 12.90" con punto decimal, como en la tienda.
 * @param {number} cents
 * @returns {string}
 */
export function soles(cents) {
  return `S/ ${(cents / 100).toFixed(2)}`;
}

/**
 * Busca un producto por su slug en el JSON del catálogo.
 * @param {unknown} catalog
 * @param {string} slug
 * @returns {RawProduct | null}
 */
export function findProduct(catalog, slug) {
  if (typeof catalog !== "object" || catalog === null || !Array.isArray(/** @type {Record<string, unknown>} */ (catalog).products)) {
    return null;
  }
  const products = /** @type {unknown[]} */ (/** @type {Record<string, unknown>} */ (catalog).products);
  for (const raw of products) {
    if (typeof raw !== "object" || raw === null) {
      continue;
    }
    const product = /** @type {Record<string, unknown>} */ (raw);
    if (product.slug === slug && typeof product.name === "string" && typeof product.price === "number") {
      return /** @type {RawProduct} */ (/** @type {unknown} */ (product));
    }
  }
  return null;
}

/**
 * Descripción corta para la vista previa: precio, oferta y primera frase.
 * @param {RawProduct} product
 * @returns {string}
 */
export function shareDescription(product) {
  const parts = [soles(product.price)];
  if (product.compareAt !== undefined && product.compareAt > product.price) {
    const off = Math.round((1 - product.price / product.compareAt) * 100);
    parts[0] += ` (antes ${soles(product.compareAt)}, −${off} %)`;
  }
  if (product.stock <= 0) {
    parts.push("Agotado por ahora");
  }
  const text = (product.description ?? "").trim();
  if (text !== "") {
    // La primera frase, recortada: las vistas previas muestran unas dos líneas.
    const first = text.split(/(?<=[.!?])\s/)[0];
    parts.push(first.length > 140 ? `${first.slice(0, 137).trimEnd()}…` : first);
  }
  return parts.join(" · ");
}

/**
 * @param {RawProduct} product
 * @param {string} origin  "https://nua-35u.pages.dev"
 * @returns {string} HTML completo.
 */
export function buildProductPage(product, origin) {
  const slug = encodeURIComponent(product.slug);
  const pageUrl = `${origin}/p/${slug}`;
  const storeUrl = `${origin}/#/producto/${slug}`;
  const photo = product.images?.[0];
  const card = product.shareImage ?? photo;
  const imageUrl = card === undefined ? `${origin}/assets/img/logo-nua.png` : `${origin}/${card}`;
  const photoUrl = photo === undefined ? imageUrl : `${origin}/${photo}`;
  const isCard = product.shareImage !== undefined;
  const title = `${product.name} · ${STORE_NAME}`;
  const description = shareDescription(product);
  const inStock = product.stock > 0;

  // Datos estructurados: Google puede mostrar precio y disponibilidad en sus resultados.
  const structured = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    image: [photoUrl],
    description: (product.description ?? "").trim() || description,
    brand: { "@type": "Brand", name: product.brand ?? STORE_NAME },
    offers: {
      "@type": "Offer",
      url: pageUrl,
      priceCurrency: "PEN",
      price: (product.price / 100).toFixed(2),
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };
  // "</" dentro de un <script> cerraría la etiqueta: se escapa la barra.
  const jsonLd = JSON.stringify(structured).replace(/</g, "\\u003c");

  const e = escapeHtml;
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(title)}</title>
<meta name="description" content="${e(description)}">
<link rel="canonical" href="${e(pageUrl)}">
<link rel="icon" href="${e(origin)}/assets/img/favicon.svg" type="image/svg+xml">
<meta property="og:type" content="product">
<meta property="og:site_name" content="${STORE_NAME}">
<meta property="og:locale" content="es_PE">
<meta property="og:title" content="${e(title)}">
<meta property="og:description" content="${e(description)}">
<meta property="og:url" content="${e(pageUrl)}">
<meta property="og:image" content="${e(imageUrl)}">
<meta property="og:image:secure_url" content="${e(imageUrl)}">
<meta property="og:image:type" content="${isCard ? "image/jpeg" : "image/webp"}">
<meta property="og:image:width" content="${isCard ? 1200 : 800}">
<meta property="og:image:height" content="${isCard ? 630 : 800}">
<meta property="og:image:alt" content="${e(product.name)}">
<meta property="product:price:amount" content="${(product.price / 100).toFixed(2)}">
<meta property="product:price:currency" content="PEN">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${jsonLd}</script>
<style>
  body { margin: 0; font-family: system-ui, sans-serif; color: #1c2a1a; background: #f6f9f4; }
  main { max-width: 32rem; margin: 0 auto; padding: 1.5rem; display: grid; gap: .75rem; }
  img { width: 100%; height: auto; border-radius: 12px; background: #fff; }
  h1 { margin: 0; font-size: 1.5rem; }
  .price { font-size: 1.4rem; font-weight: 700; color: #2f6f1f; }
  a { display: inline-block; padding: .8rem 1.2rem; border-radius: 6px; background: #2f6f1f; color: #fff; text-decoration: none; font-weight: 600; text-align: center; }
</style>
</head>
<body>
<main>
  ${photo === undefined ? "" : `<img src="${e(photoUrl)}" alt="${e(product.name)}" width="800" height="800">`}
  <h1>${e(product.name)}</h1>
  <p class="price">${e(soles(product.price))}${inStock ? "" : " · Agotado por ahora"}</p>
  <p>${e((product.description ?? "").trim())}</p>
  <a href="${e(storeUrl)}">Ver en la tienda ${STORE_NAME}</a>
</main>
<script>location.replace(${JSON.stringify(storeUrl).replace(/</g, "\\u003c")});</script>
</body>
</html>
`;
}

/**
 * Mapa del sitio para buscadores: la portada y una página por producto.
 * @param {unknown} catalog
 * @param {string} origin
 * @returns {string}
 */
export function buildSitemap(catalog, origin) {
  const products = typeof catalog === "object" && catalog !== null && Array.isArray(/** @type {Record<string, unknown>} */ (catalog).products)
    ? /** @type {unknown[]} */ (/** @type {Record<string, unknown>} */ (catalog).products)
    : [];
  const urls = [`${origin}/`];
  for (const raw of products) {
    if (typeof raw === "object" && raw !== null && typeof /** @type {Record<string, unknown>} */ (raw).slug === "string") {
      urls.push(`${origin}/p/${encodeURIComponent(/** @type {string} */ (/** @type {Record<string, unknown>} */ (raw).slug))}`);
    }
  }
  const body = urls.map((url) => `  <url><loc>${escapeHtml(url)}</loc></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}
