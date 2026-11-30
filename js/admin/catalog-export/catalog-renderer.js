// @ts-check

/**
 * @file Dibujo de una página del catálogo.
 * Responsabilidad única: pintar en un canvas una página ya distribuida
 * (cabecera con el logotipo, títulos de departamento, tarjetas de producto y
 * pie con WhatsApp) y devolver las zonas que deben ser enlaces en el PDF.
 */

import { ensureStoreFonts, wrapText } from "../media/canvas-text.js";
import { loadBitmap, loadSvg } from "../media/image-loader.js";

/** @typedef {import("../../types.js").Product} Product */
/** @typedef {import("./catalog-layout.js").PageSpec} PageSpec */
/** @typedef {import("./catalog-layout.js").LaidOutPage<Product>} ProductPage */
/** @typedef {import("./pdf-writer.js").PdfLink} PdfLink */

/**
 * Datos comunes a todas las páginas.
 * @typedef {Object} PageContext
 * @property {number} pageNumber   Desde 1.
 * @property {number} pageCount
 * @property {string} dateLabel    "noviembre de 2026"
 * @property {string} siteUrl      "https://nua-oficial.pages.dev"
 * @property {string} whatsapp     "51916669004"
 */

/** Colores de la marca, en hexadecimal para canvas (los de css/tokens.css). */
const COLORS = Object.freeze({
  paper: "#ffffff",
  photoBg: "#f1f5ee",
  ink: "#1c2a1a",
  muted: "#5b6b58",
  accent: "#2f6f1f",
  lime: "#b3d158",
  rule: "#dfe7da",
  sale: "#c7372f",
  soldOut: "#3b4339",
});

/** @type {Promise<{ mark: ImageBitmap, word: ImageBitmap }> | null} */
let logoPromise = null;

/** @returns {Promise<{ mark: ImageBitmap, word: ImageBitmap }>} */
function loadLogo() {
  if (logoPromise === null) {
    logoPromise = Promise.all([loadSvg("assets/img/logo-hoja.svg", 200), loadSvg("assets/img/logo-palabra.svg", 360)])
      .then(([mark, word]) => ({ mark, word }));
  }
  return logoPromise;
}

/**
 * @param {number} cents
 * @returns {string}
 */
function soles(cents) {
  return `S/ ${(cents / 100).toFixed(2)}`;
}

/**
 * "+51 916 669 004"
 * @param {string} digits
 * @returns {string}
 */
function prettyPhone(digits) {
  const local = digits.slice(-9);
  return `+${digits.slice(0, -9)} ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {ImageBitmap} image
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 */
function drawContained(ctx, image, x, y, width, height) {
  const scale = Math.min(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  ctx.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
}

/**
 * Etiqueta sobre la foto ("−16 %", "Agotado").
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} x
 * @param {number} y
 * @param {string} color
 * @param {number} scale
 */
function drawBadge(ctx, text, x, y, color, scale) {
  ctx.font = `700 ${Math.round(20 * scale)}px "Space Mono", monospace`;
  const padding = 12 * scale;
  const height = 34 * scale;
  const width = ctx.measureText(text).width + padding * 2;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 6 * scale);
  ctx.fill();
  ctx.fillStyle = COLORS.paper;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + padding, y + height / 2 + 1);
  ctx.textBaseline = "alphabetic";
}

/**
 * Plural en español de un nombre de variante: "Aroma" → "aromas", "Color" → "colores".
 * @param {string} word
 * @returns {string}
 */
export function pluralVariantName(word) {
  const lower = word.trim().toLowerCase();
  if (lower === "") {
    return "opciones";
  }
  if (/[aeiouáéó]$/.test(lower)) {
    return `${lower}s`;
  }
  // Termina en consonante: "color" → "colores", "luz" → "luces".
  return lower.endsWith("z") ? `${lower.slice(0, -1)}ces` : `${lower}es`;
}

/**
 * Línea de variantes: "5 aromas: Lavanda, Coco, Rosa…".
 * @param {Product} product
 * @returns {string}
 */
function variantsLine(product) {
  if (product.variants.length < 2) {
    return "";
  }
  const labels = product.variants.map((variant) => variant.label).join(", ");
  return `${product.variants.length} ${pluralVariantName(product.variantName)}: ${labels}`;
}

/**
 * Tarjeta de un producto.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Product} product
 * @param {{ x: number, y: number, width: number }} box
 * @param {PageSpec} spec
 */
async function drawProduct(ctx, product, box, spec) {
  const s = spec.fontScale;
  const { x, y, width } = box;

  ctx.fillStyle = COLORS.photoBg;
  ctx.beginPath();
  ctx.roundRect(x, y, width, spec.photo, 14);
  ctx.fill();
  try {
    drawContained(ctx, await loadBitmap(product.images[0]), x + 12, y + 12, width - 24, spec.photo - 24);
  } catch {
    // Sin foto disponible: la tarjeta queda con el fondo y el texto.
  }

  if (product.stock <= 0) {
    drawBadge(ctx, "Agotado", x + 12, y + 12, COLORS.soldOut, s);
  } else if (product.compareAt !== undefined && product.compareAt > product.price) {
    drawBadge(ctx, `−${Math.round((1 - product.price / product.compareAt) * 100)} %`, x + 12, y + 12, COLORS.sale, s);
  }

  // Texto: posiciones proporcionales al alto reservado, para que sirva en ambos formatos.
  const textTop = y + spec.photo;
  const t = spec.text;

  ctx.fillStyle = COLORS.ink;
  ctx.font = `700 ${Math.round(27 * s)}px "Bricolage Grotesque", sans-serif`;
  wrapText(ctx, product.name, width, 2).forEach((line, index) => {
    ctx.fillText(line, x, textTop + t * 0.24 + index * 31 * s);
  });

  const variants = variantsLine(product);
  if (variants !== "") {
    ctx.fillStyle = COLORS.muted;
    ctx.font = `400 ${Math.round(18 * s)}px system-ui, sans-serif`;
    ctx.fillText(wrapText(ctx, variants, width, 1)[0], x, textTop + t * 0.66);
  }

  ctx.fillStyle = COLORS.accent;
  ctx.font = `800 ${Math.round(34 * s)}px "Bricolage Grotesque", sans-serif`;
  const price = soles(product.price);
  const priceY = textTop + t * 0.95;
  ctx.fillText(price, x, priceY);

  if (product.compareAt !== undefined && product.compareAt > product.price) {
    const priceWidth = ctx.measureText(price).width;
    ctx.fillStyle = COLORS.muted;
    ctx.font = `400 ${Math.round(19 * s)}px "Space Mono", monospace`;
    const before = soles(product.compareAt);
    const beforeX = x + priceWidth + 14;
    ctx.fillText(before, beforeX, priceY - 2);
    ctx.fillRect(beforeX, priceY - 9 * s, ctx.measureText(before).width, 2);
  }
}

/**
 * Pinta una página completa.
 * @param {ProductPage} page
 * @param {PageSpec} spec
 * @param {PageContext} info
 * @returns {Promise<{ canvas: HTMLCanvasElement, links: PdfLink[] }>}
 */
export async function renderCatalogPage(page, spec, info) {
  await ensureStoreFonts();
  const logo = await loadLogo();
  const s = spec.fontScale;

  const canvas = document.createElement("canvas");
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    throw new Error("El navegador no pudo dibujar el catálogo.");
  }
  /** @type {PdfLink[]} */
  const links = [];

  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(0, 0, spec.width, spec.height);

  // ---- Cabecera: logotipo a la izquierda, título y fecha a la derecha.
  const markHeight = spec.header * 0.42;
  const headerMid = spec.header * 0.45;
  ctx.drawImage(logo.mark, spec.margin, headerMid - markHeight / 2, (logo.mark.width / logo.mark.height) * markHeight, markHeight);
  const wordHeight = markHeight * 0.58;
  ctx.drawImage(logo.word, spec.margin + markHeight * 1.12, headerMid - wordHeight / 2, (logo.word.width / logo.word.height) * wordHeight, wordHeight);

  ctx.textAlign = "right";
  ctx.fillStyle = COLORS.ink;
  ctx.font = `800 ${Math.round(42 * s)}px "Bricolage Grotesque", sans-serif`;
  ctx.fillText("Catálogo", spec.width - spec.margin, headerMid + 4);
  ctx.fillStyle = COLORS.muted;
  ctx.font = `400 ${Math.round(20 * s)}px "Space Mono", monospace`;
  ctx.fillText(info.dateLabel, spec.width - spec.margin, headerMid + 36 * s);
  ctx.textAlign = "left";

  ctx.fillStyle = COLORS.lime;
  ctx.fillRect(spec.margin, spec.header - 26, spec.width - spec.margin * 2, 4);

  // ---- Secciones y productos.
  for (const placement of page.placements) {
    if (placement.kind === "section") {
      ctx.fillStyle = COLORS.ink;
      ctx.font = `800 ${Math.round(36 * s)}px "Bricolage Grotesque", sans-serif`;
      const title = placement.continued ? `${placement.title} (continuación)` : placement.title;
      ctx.fillText(title, placement.x, placement.y + placement.height * 0.62);
      continue;
    }
    await drawProduct(ctx, placement.item, placement, spec);
    links.push({
      x: placement.x,
      y: placement.y,
      width: placement.width,
      height: placement.height,
      url: `${info.siteUrl}/p/${encodeURIComponent(placement.item.slug)}`,
    });
  }

  // ---- Pie: WhatsApp (enlace) y número de página.
  const footerTop = spec.height - spec.footer;
  ctx.fillStyle = COLORS.rule;
  ctx.fillRect(spec.margin, footerTop + 10, spec.width - spec.margin * 2, 2);
  const footerY = footerTop + spec.footer * 0.62;

  ctx.fillStyle = COLORS.accent;
  ctx.font = `700 ${Math.round(24 * s)}px system-ui, sans-serif`;
  const whatsappText = `Pide por WhatsApp: ${prettyPhone(info.whatsapp)}`;
  ctx.fillText(whatsappText, spec.margin, footerY);
  const greeting = encodeURIComponent("Hola, vi el catálogo de Núa y quiero hacer un pedido.");
  links.push({
    x: spec.margin,
    y: footerTop + 12,
    width: ctx.measureText(whatsappText).width,
    height: spec.footer - 16,
    url: `https://wa.me/${info.whatsapp}?text=${greeting}`,
  });

  ctx.textAlign = "right";
  ctx.fillStyle = COLORS.muted;
  ctx.font = `400 ${Math.round(18 * s)}px "Space Mono", monospace`;
  const host = info.siteUrl.replace(/^https?:\/\//, "");
  ctx.fillText(`${host} · ${info.pageNumber}/${info.pageCount}`, spec.width - spec.margin, footerY);
  ctx.textAlign = "left";

  return { canvas, links };
}
