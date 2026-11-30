// @ts-check

/**
 * @file Tarjeta para compartir un producto.
 * Responsabilidad única: dibujar la imagen de 1200×630 que WhatsApp, Facebook
 * y otras apps muestran al pegar el enlace de un producto: foto, nombre,
 * precio (con la oferta si la hay) y el logotipo de Núa.
 *
 * Se entrega en JPEG: es el formato que todas las apps aceptan en las vistas
 * previas, y a esta calidad pesa unos 60–120 KB (WhatsApp descarta las de más de 600 KB).
 */

import { solidBorderColor } from "../../lib/border-color.js";
import { ensureStoreFonts, wrapText } from "./canvas-text.js";
import { loadBitmap, loadSvg } from "./image-loader.js";
import { formatSaleEnd } from "../../domain/sale-window.js";

/** @typedef {import("../../types.js").Product} Product */

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;
const JPEG_QUALITY = 0.86;

/** Colores del logotipo y la tienda (los mismos tokens que css/tokens.css, en hexadecimal para canvas). */
const COLORS = Object.freeze({
  paper: "#ffffff",
  photoBg: "#eef3ea",
  ink: "#1c2a1a",
  muted: "#5b6b58",
  accent: "#2f6f1f",
  sale: "#c7372f",
  soldOut: "#3b4339",
});

/** Logotipo rasterizado una sola vez por sesión. */
/** @type {Promise<{ mark: ImageBitmap, word: ImageBitmap }> | null} */
let logoPromise = null;

/** @returns {Promise<{ mark: ImageBitmap, word: ImageBitmap }>} */
function loadLogo() {
  if (logoPromise === null) {
    logoPromise = Promise.all([loadSvg("assets/img/logo-hoja.svg", 140), loadSvg("assets/img/logo-palabra.svg", 260)])
      .then(([mark, word]) => ({ mark, word }));
  }
  return logoPromise;
}

/**
 * "S/ 12.90"
 * @param {number} cents
 * @returns {string}
 */
function soles(cents) {
  return `S/ ${(cents / 100).toFixed(2)}`;
}

/**
 * Dibuja una imagen dentro de una caja, sin deformarla y centrada.
 * @param {CanvasRenderingContext2D} ctx
 * @param {ImageBitmap} image
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 * @returns {void}
 */
function drawContained(ctx, image, x, y, width, height) {
  const scale = Math.min(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  ctx.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
}

/**
 * Etiqueta redondeada con texto ("−16 %", "Agotado").
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} x
 * @param {number} y      Línea superior de la etiqueta.
 * @param {string} color
 * @returns {number} Ancho dibujado.
 */
function drawBadge(ctx, text, x, y, color) {
  ctx.font = '700 28px "Space Mono", monospace';
  const width = ctx.measureText(text).width + 28;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, width, 46, 8);
  ctx.fill();
  ctx.fillStyle = COLORS.paper;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + 14, y + 24);
  ctx.textBaseline = "alphabetic";
  return width;
}

/**
 * Color liso del borde de la foto, o null (fondo transparente o variado).
 * @param {ImageBitmap} photo
 * @returns {string | null}
 */
function photoBackground(photo) {
  const size = 24;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null) {
    return null;
  }
  context.drawImage(photo, 0, 0, size, size);
  return solidBorderColor(context.getImageData(0, 0, size, size).data, size, size);
}

/**
 * Dibuja la tarjeta de un producto y la devuelve en JPEG.
 * @param {Product} product
 * @returns {Promise<Blob>}
 */
export async function renderShareCard(product) {
  await ensureStoreFonts();
  const [logo, photo] = await Promise.all([loadLogo(), loadBitmap(product.images[0])]);

  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    throw new Error("El navegador no pudo dibujar la tarjeta.");
  }

  // Fondo y foto: un cuadrado a la izquierda, del alto de la tarjeta.
  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  // Si la foto trae fondo liso (blanco de estudio), el cuadro de la foto toma ese color.
  ctx.fillStyle = photoBackground(photo) ?? COLORS.photoBg;
  ctx.fillRect(0, 0, CARD_HEIGHT, CARD_HEIGHT);
  drawContained(ctx, photo, 35, 35, CARD_HEIGHT - 70, CARD_HEIGHT - 70);

  // Columna de texto.
  const left = CARD_HEIGHT + 60;
  const width = CARD_WIDTH - left - 60;

  const markHeight = 64;
  ctx.drawImage(logo.mark, left, 52, (logo.mark.width / logo.mark.height) * markHeight, markHeight);
  const wordHeight = 38;
  ctx.drawImage(logo.word, left + 72, 66, (logo.word.width / logo.word.height) * wordHeight, wordHeight);

  ctx.fillStyle = COLORS.ink;
  ctx.font = '800 50px "Bricolage Grotesque", sans-serif';
  const nameLines = wrapText(ctx, product.name, width, 3);
  let y = 200;
  for (const line of nameLines) {
    ctx.fillText(line, left, y);
    y += 60;
  }

  y += 50;
  ctx.fillStyle = COLORS.accent;
  ctx.font = '800 84px "Bricolage Grotesque", sans-serif';
  ctx.fillText(soles(product.price), left, y);

  y += 26;
  if (product.stock <= 0) {
    drawBadge(ctx, "Agotado", left, y, COLORS.soldOut);
  } else if (product.compareAt !== undefined && product.compareAt > product.price) {
    ctx.fillStyle = COLORS.muted;
    ctx.font = '400 32px "Space Mono", monospace';
    const before = `antes ${soles(product.compareAt)}`;
    ctx.fillText(before, left, y + 34);
    const beforeWidth = ctx.measureText(before).width;
    // Tachado a mano: canvas no tiene text-decoration.
    ctx.fillRect(left + 106, y + 23, beforeWidth - 106, 3);
    const off = Math.round((1 - product.price / product.compareAt) * 100);
    drawBadge(ctx, `−${off} %`, left + beforeWidth + 18, y + 2, COLORS.sale);
    if (product.saleEndsAt !== undefined) {
      ctx.fillStyle = COLORS.sale;
      ctx.font = '700 26px system-ui, sans-serif';
      ctx.fillText(`Oferta hasta el ${formatSaleEnd(product.saleEndsAt)}`, left, y + 92);
    }
  }

  ctx.fillStyle = COLORS.muted;
  ctx.font = '600 26px system-ui, sans-serif';
  ctx.fillText("Pídelo por WhatsApp", left, CARD_HEIGHT - 56);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(new Error("No se pudo crear la imagen de la tarjeta."));
      } else {
        resolve(blob);
      }
    }, "image/jpeg", JPEG_QUALITY);
  });
}
