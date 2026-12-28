// @ts-check

/**
 * @file Dibujo de una página del catálogo.
 * Responsabilidad única: pintar en un canvas una página ya distribuida
 * (cabecera con el logotipo, títulos de departamento, tarjetas de producto,
 * familias —un producto con cada uno de sus tipos— y pie con WhatsApp) y
 * devolver las zonas que deben ser enlaces en el PDF.
 */

import { ensureStoreFonts, wrapText } from "../media/canvas-text.js";
import { loadBitmap, loadSvg } from "../media/image-loader.js";
import { drawProductPhoto } from "../media/photo-draw.js";
import { isSoldOut, isVariantAvailable } from "../../domain/availability.js";
import { listPrice, shownPrice, shownPriceText, wholesaleTeaser } from "../../domain/line-price.js";
import { pluralVariantName } from "../../domain/variant-kinds.js";
import { soles } from "../../lib/format.js";
import { familyCountLabel } from "./catalog-families.js";

/** @typedef {import("../../types.js").Product} Product */
/** @typedef {import("../../types.js").ProductVariant} ProductVariant */
/** @typedef {import("./catalog-families.js").ProductFamily} ProductFamily */
/** @typedef {import("./catalog-layout.js").Box} Box */
/** @typedef {import("./catalog-layout.js").FamilyCell} FamilyCell */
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
 * @property {(product: Product) => ProductFamily | null} familyOf
 *   La familia de un producto: las variantes que enseña una por una (null si va como una tarjeta más).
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
 * "+51 916 669 004"
 * @param {string} digits
 * @returns {string}
 */
function prettyPhone(digits) {
  const local = digits.slice(-9);
  return `+${digits.slice(0, -9)} ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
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
 * Nota al pie de la foto ("6 o más: S/ 16.00 c/u"): el precio por mayor. En un
 * catálogo que se reparte es justo lo que busca quien compra por cantidad.
 * Si el texto no cabe a lo ancho de la tarjeta, la letra se achica hasta que quepa.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} x       Borde izquierdo de la nota.
 * @param {number} bottom  Borde inferior de la nota.
 * @param {number} maxWidth
 * @param {number} scale
 */
function drawPhotoNote(ctx, text, x, bottom, maxWidth, scale) {
  const padding = 10 * scale;
  let fontSize = Math.round(18 * scale);
  ctx.font = `700 ${fontSize}px "Space Mono", monospace`;
  let textWidth = ctx.measureText(text).width;
  const room = maxWidth - padding * 2;
  if (textWidth > room) {
    fontSize = Math.max(10, Math.floor(fontSize * (room / textWidth)));
    ctx.font = `700 ${fontSize}px "Space Mono", monospace`;
    textWidth = ctx.measureText(text).width;
  }

  const height = 30 * scale;
  ctx.fillStyle = COLORS.accent;
  ctx.beginPath();
  ctx.roundRect(x, bottom - height, textWidth + padding * 2, height, 6 * scale);
  ctx.fill();
  ctx.fillStyle = COLORS.paper;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + padding, bottom - height / 2 + 1);
  ctx.textBaseline = "alphabetic";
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
  // Las agotadas no se anuncian en un catálogo que se reparte: quien lo recibe las pediría.
  const labels = product.variants.filter((variant) => variant.soldOut !== true).map((variant) => variant.label);
  if (labels.length === 0) {
    return "";
  }
  return `${labels.length} ${pluralVariantName(product.variantName)}: ${labels.join(", ")}`;
}

/**
 * Tarjeta de un producto.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Product} product
 * @param {{ x: number, y: number, width: number }} box
 * @param {PageSpec} spec
 * @param {number} [memberCount]
 *   Si el producto va como familia, cuántos tipos enseña a su lado: la tarjeta dice
 *   solo cuántos son (sus nombres ya van, uno por uno, con su foto).
 */
async function drawProduct(ctx, product, box, spec, memberCount = 0) {
  const s = spec.fontScale;
  const { x, y, width } = box;

  /** @type {import("../media/photo-draw.js").PhotoBox} */
  const photoBox = { x, y, width, height: spec.photo, radius: 14, padding: 12, paper: COLORS.photoBg };
  try {
    // Mismo tratamiento que en la tienda: un afiche o una foto de estudio llenan su cuadro.
    drawProductPhoto(ctx, await loadBitmap(product.images[0]), photoBox);
  } catch {
    // Sin foto disponible: la tarjeta queda con el fondo y el texto.
    ctx.fillStyle = photoBox.paper;
    ctx.beginPath();
    ctx.roundRect(photoBox.x, photoBox.y, photoBox.width, photoBox.height, photoBox.radius);
    ctx.fill();
  }

  // El precio anunciado: el más bajo de sus variantes («Desde…» si las hay más caras).
  const shown = shownPrice(product);
  if (isSoldOut(product)) {
    drawBadge(ctx, "Agotado", x + 12, y + 12, COLORS.soldOut, s);
  } else if (shown.compareAt !== undefined) {
    drawBadge(ctx, `−${Math.round((1 - shown.cents / shown.compareAt) * 100)} %`, x + 12, y + 12, COLORS.sale, s);
  }

  // El precio por mayor, si lo tiene: su primer escalón, igual que en la tarjeta de la tienda.
  // De un agotado no se anuncia: quien recibe el catálogo lo pediría.
  const wholesaleNote = isSoldOut(product) ? null : wholesaleTeaser(product, soles);
  if (wholesaleNote !== null) {
    drawPhotoNote(ctx, wholesaleNote, x + 12, y + spec.photo - 12, width - 24, s);
  }

  // Texto: posiciones proporcionales al alto reservado, para que sirva en ambos formatos.
  const textTop = y + spec.photo;
  const t = spec.text;

  ctx.fillStyle = COLORS.ink;
  ctx.font = `700 ${Math.round(27 * s)}px "Bricolage Grotesque", sans-serif`;
  wrapText(ctx, product.name, width, 2).forEach((line, index) => {
    ctx.fillText(line, x, textTop + t * 0.24 + index * 31 * s);
  });

  const variants = memberCount > 0 ? familyCountLabel(product, memberCount) : variantsLine(product);
  if (variants !== "") {
    ctx.fillStyle = COLORS.muted;
    ctx.font = `400 ${Math.round(18 * s)}px system-ui, sans-serif`;
    ctx.fillText(wrapText(ctx, variants, width, 1)[0], x, textTop + t * 0.66);
  }

  ctx.fillStyle = COLORS.accent;
  ctx.font = `800 ${Math.round(34 * s)}px "Bricolage Grotesque", sans-serif`;
  const price = shownPriceText(product, soles);
  const priceY = textTop + t * 0.95;
  ctx.fillText(price, x, priceY);

  if (shown.compareAt !== undefined) {
    const priceWidth = ctx.measureText(price).width;
    ctx.fillStyle = COLORS.muted;
    ctx.font = `400 ${Math.round(19 * s)}px "Space Mono", monospace`;
    const before = soles(shown.compareAt);
    const beforeX = x + priceWidth + 14;
    ctx.fillText(before, beforeX, priceY - 2);
    ctx.fillRect(beforeX, priceY - 9 * s, ctx.measureText(before).width, 2);
  }
}

/**
 * Celda de un tipo dentro de una familia: su foto, su nombre y, si no todos
 * cuestan lo mismo, su precio.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Product} product
 * @param {ProductVariant} variant
 * @param {FamilyCell} cell
 * @param {PageSpec} spec
 * @param {boolean} priced  La celda dice su precio (la distribución ya le reservó esa línea).
 */
async function drawVariantCell(ctx, product, variant, cell, spec, priced) {
  const s = spec.fontScale;
  const side = cell.width;
  const available = isVariantAvailable(product, variant);

  /** @type {import("../media/photo-draw.js").PhotoBox} */
  const photoBox = { x: cell.x, y: cell.y, width: side, height: side, radius: 10, padding: 6, paper: COLORS.photoBg };
  try {
    // La miniatura basta para este tamaño; un tipo sin foto propia enseña la del producto.
    const path = variant.thumbnail ?? variant.image ?? product.thumbnail;
    drawProductPhoto(ctx, await loadBitmap(path), photoBox);
  } catch {
    ctx.fillStyle = photoBox.paper;
    ctx.beginPath();
    ctx.roundRect(photoBox.x, photoBox.y, photoBox.width, photoBox.height, photoBox.radius);
    ctx.fill();
  }

  if (!available) {
    // Agotado (solo sale si se pidió incluir lo agotado): la foto se apaga y lo dice encima.
    ctx.save();
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = COLORS.paper;
    ctx.beginPath();
    ctx.roundRect(photoBox.x, photoBox.y, photoBox.width, photoBox.height, photoBox.radius);
    ctx.fill();
    ctx.restore();
    drawBadge(ctx, "Agotado", cell.x + 6, cell.y + 6, COLORS.soldOut, s * 0.72);
  }

  // El nombre, en hasta tres líneas, y debajo el precio si cada tipo tiene el suyo.
  const lineHeight = 21 * s;
  const firstBaseline = cell.y + side + 23 * s;
  ctx.fillStyle = available ? COLORS.ink : COLORS.muted;
  ctx.font = `600 ${Math.round(17 * s)}px system-ui, sans-serif`;
  const lines = wrapText(ctx, variant.label, cell.width, 3);
  lines.forEach((line, index) => {
    ctx.fillText(line, cell.x, firstBaseline + index * lineHeight);
  });

  if (priced) {
    ctx.fillStyle = available ? COLORS.accent : COLORS.muted;
    ctx.font = `700 ${Math.round(17 * s)}px "Space Mono", monospace`;
    ctx.fillText(soles(listPrice(product, variant)), cell.x, firstBaseline + lines.length * lineHeight);
  }
}

/**
 * Columna izquierda de una familia que continúa en otra página: su nombre y su
 * precio, para que las celdas de al lado no queden sin dueño. Cada página se
 * tiene que entender sola: en un estado de WhatsApp se ve sin la anterior.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Product} product
 * @param {Box} box
 * @param {PageSpec} spec
 */
function drawFamilyContinuation(ctx, product, box, spec) {
  const s = spec.fontScale;
  const nameLineHeight = 31 * s;
  const firstBaseline = box.y + 30 * s;

  ctx.fillStyle = COLORS.ink;
  ctx.font = `700 ${Math.round(27 * s)}px "Bricolage Grotesque", sans-serif`;
  const lines = wrapText(ctx, product.name, box.width, 3);
  lines.forEach((line, index) => {
    ctx.fillText(line, box.x, firstBaseline + index * nameLineHeight);
  });

  const noteBaseline = firstBaseline + (lines.length - 1) * nameLineHeight + 27 * s;
  ctx.fillStyle = COLORS.muted;
  ctx.font = `400 ${Math.round(18 * s)}px system-ui, sans-serif`;
  ctx.fillText("(continuación)", box.x, noteBaseline);

  ctx.fillStyle = COLORS.accent;
  ctx.font = `800 ${Math.round(28 * s)}px "Bricolage Grotesque", sans-serif`;
  ctx.fillText(shownPriceText(product, soles), box.x, noteBaseline + 38 * s);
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

    if (placement.kind === "family") {
      // Un producto con sus tipos: su tarjeta a la izquierda (o su nombre, si la familia
      // viene de la página anterior) y, al lado, cada tipo con su foto y su nombre.
      const family = info.familyOf(placement.item);
      const members = family === null ? [] : family.members;
      if (placement.first) {
        await drawProduct(ctx, placement.item, placement.card, spec, members.length);
      } else {
        drawFamilyContinuation(ctx, placement.item, placement.card, spec);
      }
      for (const cell of placement.cells) {
        const variant = members[cell.member];
        if (family !== null && variant !== undefined) {
          await drawVariantCell(ctx, placement.item, variant, cell, spec, family.priced);
        }
      }
    } else {
      await drawProduct(ctx, placement.item, placement, spec);
    }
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
