// @ts-check
/// <reference lib="webworker" />

/**
 * @file Worker que optimiza fotos de producto.
 * Responsabilidad única: recibir una imagen (Blob) y devolverla reducida a los
 * tamaños pedidos y codificada en WebP, sin bloquear la interfaz.
 *
 * Reducir una foto de 4000 px a 800 px de un solo golpe produce dientes de
 * sierra; aquí se reduce a la mitad sucesivamente y el último paso va directo
 * al tamaño final, con suavizado de alta calidad.
 */

const worker = /** @type {DedicatedWorkerGlobalScope} */ (/** @type {unknown} */ (self));

/**
 * @typedef {Object} ResizeRequest
 * @property {number} id
 * @property {Blob} file
 * @property {number[]} sizes     Lado mayor de cada salida, en px.
 * @property {number} quality     0–1.
 */

/**
 * @typedef {Object} ResizeOutput
 * @property {number} size
 * @property {Blob} blob
 * @property {number} width
 * @property {number} height
 */

/**
 * Dibuja una imagen escalada en un lienzo nuevo.
 * @param {CanvasImageSource} source
 * @param {number} width
 * @param {number} height
 * @returns {OffscreenCanvas}
 */
function drawScaled(source, width, height) {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = /** @type {OffscreenCanvasRenderingContext2D} */ (canvas.getContext("2d"));
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

/**
 * Reduce por mitades y termina en el tamaño exacto.
 * @param {ImageBitmap} bitmap
 * @param {number} maxSide
 * @returns {OffscreenCanvas}
 */
function resize(bitmap, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const targetW = Math.max(1, Math.round(bitmap.width * scale));
  const targetH = Math.max(1, Math.round(bitmap.height * scale));

  /** @type {CanvasImageSource} */
  let current = bitmap;
  let currentW = bitmap.width;
  let currentH = bitmap.height;

  while (currentW / 2 > targetW && currentH / 2 > targetH) {
    currentW = Math.round(currentW / 2);
    currentH = Math.round(currentH / 2);
    current = drawScaled(current, currentW, currentH);
  }

  return drawScaled(current, targetW, targetH);
}

worker.addEventListener("message", async (event) => {
  /** @type {ResizeRequest} */
  const request = event.data;

  try {
    // imageOrientation: respeta el giro guardado por la cámara del celular (EXIF).
    const bitmap = await createImageBitmap(request.file, { imageOrientation: "from-image" });

    /** @type {ResizeOutput[]} */
    const outputs = [];
    for (const size of request.sizes) {
      const canvas = resize(bitmap, size);
      const blob = await canvas.convertToBlob({ type: "image/webp", quality: request.quality });
      outputs.push({ size, blob, width: canvas.width, height: canvas.height });
    }
    bitmap.close();

    worker.postMessage({ id: request.id, ok: true, outputs });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    worker.postMessage({ id: request.id, ok: false, message });
  }
});
