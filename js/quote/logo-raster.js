// @ts-check

/**
 * @file Logo de la tienda como JPEG para el PDF.
 * Responsabilidad única: dibujar el logo vectorial (SVG) sobre fondo blanco en
 * un canvas y devolverlo como JPEG, que el PDF incrusta tal cual. Se hace a
 * 3× el tamaño impreso para que salga nítido en papel.
 */

/** @typedef {import("../lib/pdf/pdf-document.js").PdfImage} PdfImage */

const LOGO_URL = "assets/img/logo-nua.svg";
const TARGET_HEIGHT_PX = 220;

/** Logo ya preparado (se reutiliza entre cotizaciones). */
/** @type {Promise<PdfImage | null> | null} */
let cached = null;

/**
 * @param {string} url
 * @returns {Promise<HTMLImageElement>}
 */
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", () => reject(new Error("No se pudo cargar el logo.")));
    image.src = url;
  });
}

/**
 * @returns {Promise<PdfImage | null>}  null si no se pudo (el PDF usa el nombre en texto).
 */
async function rasterize() {
  try {
    const image = await loadImage(LOGO_URL);
    const ratio = image.naturalWidth / image.naturalHeight || 1;
    const height = TARGET_HEIGHT_PX;
    const width = Math.round(height * ratio);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (context === null) {
      return null;
    }
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (!(blob instanceof Blob)) {
      return null;
    }
    return { jpeg: new Uint8Array(await blob.arrayBuffer()), pixelWidth: width, pixelHeight: height };
  } catch {
    return null;
  }
}

/**
 * Logo listo para el PDF (se prepara una sola vez).
 * @returns {Promise<PdfImage | null>}
 */
export function logoForPdf() {
  cached ??= rasterize();
  return cached;
}
