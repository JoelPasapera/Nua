// @ts-check

/**
 * @file Etiquetas de producto dibujadas en canvas.
 * Responsabilidad única: generar las texturas de etiqueta con la marca Núa
 * (hoja del logotipo, nombre, aroma y contenido).
 *
 * Herramienta interna para producir las imágenes del catálogo; no forma parte
 * de la tienda.
 */

import * as THREE from "three";

/** @type {HTMLImageElement | null} */
let logo = null;

/**
 * Carga la hoja del logotipo y las fuentes antes de dibujar.
 * @returns {Promise<void>}
 */
export async function loadLabelAssets() {
  const faces = [
    new FontFace("Bricolage", "url(./bricolage-grotesque-latin-wght-normal.woff2)", { weight: "200 800" }),
    new FontFace("Mono", "url(./space-mono-latin-700-normal.woff2)", { weight: "700" }),
  ];
  for (const face of faces) {
    document.fonts.add(await face.load());
  }

  logo = await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = "./logo-hoja.svg";
  });
}

/**
 * @typedef {Object} LabelSpec
 * @property {string} title       Tipo de producto ("Shampoo").
 * @property {string} [subtitle]  Aroma o variante ("Lavanda").
 * @property {string} [size]      Contenido ("400 ml").
 * @property {string} paper       Fondo de la etiqueta.
 * @property {string} ink         Color del texto.
 * @property {string} accent      Color del aroma (banda y detalles).
 * @property {number} [width]
 * @property {number} [height]
 * @property {number} [wrap]      0–1: fracción horizontal que ocupa el diseño (para etiquetas que envuelven).
 * @property {boolean} [transparent] Fondo transparente (para impresiones directas sobre el envase).
 */

/**
 * Ajusta el tamaño de letra para que el texto quepa en un ancho.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {string} font  Plantilla con {s} para el tamaño.
 * @param {number} maxSize
 * @param {number} maxWidth
 * @returns {number}
 */
function fitText(ctx, text, font, maxSize, maxWidth) {
  let size = maxSize;
  ctx.font = font.replace("{s}", String(size));
  while (ctx.measureText(text).width > maxWidth && size > 10) {
    size -= 2;
    ctx.font = font.replace("{s}", String(size));
  }
  return size;
}

/**
 * Dibuja la etiqueta en un canvas.
 * @param {LabelSpec} spec
 * @returns {HTMLCanvasElement}
 */
export function drawLabel(spec) {
  const width = spec.width ?? 1024;
  const height = spec.height ?? 1024;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));

  if (spec.transparent !== true) {
    ctx.fillStyle = spec.paper;
    ctx.fillRect(0, 0, width, height);
  }

  // Zona útil centrada (en etiquetas que envuelven, el centro es la cara frontal).
  const wrap = spec.wrap ?? 1;
  const zoneW = width * wrap;
  const x0 = (width - zoneW) / 2;
  const cx = width / 2;
  const unit = Math.min(zoneW, height);

  // Banda del aroma abajo.
  if (spec.transparent !== true) {
    ctx.fillStyle = spec.accent;
    ctx.fillRect(0, height * 0.86, width, height * 0.06);
  }

  // Hoja.
  if (logo !== null) {
    const s = unit * 0.24;
    ctx.drawImage(logo, cx - s / 2, height * 0.08, s, s);
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = spec.ink;

  // Marca.
  ctx.font = `800 ${Math.round(unit * 0.15)}px Bricolage`;
  ctx.letterSpacing = `${Math.round(unit * 0.012)}px`;
  ctx.fillText("NÚA", cx, height * 0.08 + unit * 0.24 + unit * 0.15);
  ctx.letterSpacing = "0px";

  // Línea fina.
  ctx.fillStyle = spec.accent;
  ctx.fillRect(cx - unit * 0.12, height * 0.52, unit * 0.24, Math.max(3, unit * 0.008));

  // Título.
  ctx.fillStyle = spec.ink;
  const titleSize = fitText(ctx, spec.title, "700 {s}px Bricolage", Math.round(unit * 0.12), zoneW * 0.86);
  ctx.fillText(spec.title, cx, height * 0.52 + titleSize * 1.15);

  // Aroma.
  if (spec.subtitle !== undefined) {
    ctx.globalAlpha = 0.95;
    fitText(ctx, spec.subtitle, "600 {s}px Bricolage", Math.round(unit * 0.075), zoneW * 0.86);
    ctx.fillText(spec.subtitle, cx, height * 0.52 + titleSize * 1.15 + unit * 0.1);
    ctx.globalAlpha = 1;
  }

  // Contenido.
  if (spec.size !== undefined) {
    ctx.font = `700 ${Math.round(unit * 0.05)}px Mono`;
    ctx.fillText(spec.size, cx, height * 0.82);
  }

  void x0;
  return canvas;
}

/**
 * @param {LabelSpec} spec
 * @returns {THREE.CanvasTexture}
 */
export function labelTexture(spec) {
  const texture = new THREE.CanvasTexture(drawLabel(spec));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/**
 * Hoja sola en relieve (para jabones y tapas).
 * @param {string} color
 * @param {number} [size]
 * @returns {THREE.CanvasTexture}
 */
export function embossTexture(color, size = 512) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  if (logo !== null) {
    ctx.globalAlpha = 0.9;
    ctx.drawImage(logo, size * 0.32, size * 0.12, size * 0.36, size * 0.36);
  }
  ctx.globalAlpha = 1;
  ctx.font = `800 ${Math.round(size * 0.17)}px Bricolage`;
  ctx.letterSpacing = `${Math.round(size * 0.02)}px`;
  ctx.fillText("NÚA", size / 2, size * 0.72);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Textura de ruido para rizo de toalla o superficies rugosas.
 * @param {number} [size]
 * @param {number} [scale]  Tamaño del grano en px.
 * @returns {THREE.CanvasTexture}
 */
export function noiseTexture(size = 512, scale = 2) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  const image = ctx.createImageData(size, size);
  // Generador pseudoaleatorio fijo: los renders salen idénticos en cada ejecución.
  let seed = 1234567;
  const random = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (let y = 0; y < size; y += scale) {
    for (let x = 0; x < size; x += scale) {
      const value = 110 + random() * 145;
      for (let dy = 0; dy < scale; dy += 1) {
        for (let dx = 0; dx < scale; dx += 1) {
          const index = ((y + dy) * size + (x + dx)) * 4;
          image.data[index] = value;
          image.data[index + 1] = value;
          image.data[index + 2] = value;
          image.data[index + 3] = 255;
        }
      }
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
