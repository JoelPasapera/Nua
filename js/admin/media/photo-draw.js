// @ts-check

/**
 * @file Foto de producto dibujada en un lienzo.
 * Responsabilidad única: dibujar una foto dentro de una caja con el mismo
 * tratamiento que le da la tienda (DESIGN.md), para que la tarjeta de WhatsApp
 * y el catálogo en PDF se vean igual que la página:
 *
 *   - Recorte (fondo transparente): entero, con margen, sobre el color de papel.
 *   - Con fondo propio (afiche, foto de estudio): a sangre. La foto ocupa la
 *     caja entera sin recortarse, y lo que sobre se pinta con la prolongación
 *     de sus bordes.
 */

import { borderSummary } from "../../lib/border-color.js";
import { buildPhotoExtension } from "../../lib/photo-extension.js";
import { containRect, extensionRect } from "../../lib/photo-fit.js";

/**
 * Caja donde se dibuja la foto.
 * @typedef {Object} PhotoBox
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 * @property {number} radius    Radio de las esquinas (0 = rectas).
 * @property {number} padding   Margen que rodea a un recorte dentro de la caja.
 * @property {string} paper     Color de la caja bajo un recorte ("#rrggbb").
 */

/** Lado del lienzo donde se mira el borde de la foto (igual que en la tienda). */
const SAMPLE = 24;

/**
 * Borde de una foto ya cargada.
 * @param {ImageBitmap} photo
 * @returns {import("../../lib/border-color.js").BorderSummary | null}
 */
function borderOf(photo) {
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE;
  canvas.height = SAMPLE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null) {
    return null;
  }
  context.drawImage(photo, 0, 0, SAMPLE, SAMPLE);
  return borderSummary(context.getImageData(0, 0, SAMPLE, SAMPLE).data, SAMPLE, SAMPLE);
}

/**
 * Dibuja la foto en la caja. Todo queda recortado a la caja (y a sus esquinas).
 * @param {CanvasRenderingContext2D} ctx
 * @param {ImageBitmap} photo
 * @param {PhotoBox} box
 * @returns {void}
 */
export function drawProductPhoto(ctx, photo, box) {
  const border = borderOf(photo);
  const hasOwnBackground = border !== null && border.opaque;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.width, box.height, box.radius);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (!hasOwnBackground) {
    // Recorte: descansa sobre el papel, con aire alrededor.
    ctx.fillStyle = box.paper;
    ctx.fillRect(box.x, box.y, box.width, box.height);
    const inner = containRect(box.width - box.padding * 2, box.height - box.padding * 2, photo.width, photo.height);
    ctx.drawImage(photo, box.x + box.padding + inner.x, box.y + box.padding + inner.y, inner.width, inner.height);
    ctx.restore();
    return;
  }

  // A sangre: primero la prolongación de los bordes, encima la foto entera.
  ctx.fillStyle = border.color;
  ctx.fillRect(box.x, box.y, box.width, box.height);
  const extension = buildPhotoExtension(photo, photo.width, photo.height, border.color);
  if (extension !== null) {
    const around = extensionRect(box.width, box.height, photo.width, photo.height);
    ctx.drawImage(extension.canvas, box.x + around.x, box.y + around.y, around.width, around.height);
  }
  const fitted = containRect(box.width, box.height, photo.width, photo.height);
  ctx.drawImage(photo, box.x + fitted.x, box.y + fitted.y, fitted.width, fitted.height);
  ctx.restore();
}
