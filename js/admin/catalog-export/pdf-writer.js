// @ts-check

/**
 * @file Escritor de PDF mínimo, hecho desde cero.
 * Responsabilidad única: armar un PDF válido (versión 1.4) a partir de
 * páginas que son imágenes JPEG, con zonas de la página que abren un enlace.
 * Sin DOM: se prueba en Node y se valida con qpdf.
 *
 * Por qué es tan pequeño: un JPEG se puede meter en un PDF tal cual (filtro
 * DCTDecode), sin volver a comprimirlo. Cada página es entonces: un objeto
 * página, un flujo de contenido que dibuja la imagen a página completa, el
 * objeto imagen y una anotación por enlace.
 */

/**
 * Zona tocable de la página, en píxeles de la imagen (origen arriba a la izquierda).
 * @typedef {Object} PdfLink
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 * @property {string} url  Dirección https (solo caracteres ASCII; usar encodeURI).
 */

/**
 * @typedef {Object} PdfPage
 * @property {Uint8Array} jpeg   Imagen de la página completa.
 * @property {number} pixelWidth
 * @property {number} pixelHeight
 * @property {PdfLink[]} links
 */

/**
 * @typedef {Object} PdfOptions
 * @property {number} pageWidthPt   Ancho de la página en puntos (A4: 595.28).
 * @property {number} pageHeightPt  Alto en puntos (A4: 841.89).
 * @property {string} title         Título del documento (admite tildes).
 */

/** A4 en puntos tipográficos (1 pt = 1/72 de pulgada). */
export const A4 = Object.freeze({ widthPt: 595.28, heightPt: 841.89 });

const encoder = new TextEncoder();

/**
 * Número con como mucho dos decimales, sin notación exponencial (el PDF no la admite).
 * @param {number} value
 * @returns {string}
 */
function num(value) {
  return Number(value.toFixed(2)).toString();
}

/**
 * Texto en UTF-16BE con marca de orden, en hexadecimal: la forma estándar de
 * guardar tildes y eñes en los metadatos del PDF.
 * @param {string} text
 * @returns {string} "<FEFF00...>"
 */
export function pdfTextString(text) {
  let hex = "FEFF";
  for (let i = 0; i < text.length; i += 1) {
    hex += text.charCodeAt(i).toString(16).padStart(4, "0").toUpperCase();
  }
  return `<${hex}>`;
}

/**
 * Cadena literal ASCII para el PDF: escapa los caracteres con significado.
 * @param {string} text
 * @returns {string} "(...)"
 */
export function pdfLiteral(text) {
  if (/[^\x20-\x7e]/.test(text)) {
    throw new Error("Los enlaces del PDF deben ir codificados en ASCII (usa encodeURI).");
  }
  return `(${text.replace(/[\\()]/g, (char) => `\\${char}`)})`;
}

/**
 * Acumula bytes y recuerda dónde empieza cada objeto (para la tabla xref).
 */
class PdfBuffer {
  constructor() {
    /** @type {Uint8Array[]} */
    this.chunks = [];
    this.length = 0;
    /** @type {number[]} Posición de cada objeto; el índice 0 queda libre, como exige el formato. */
    this.offsets = [0];
  }

  /** @param {string | Uint8Array} data */
  write(data) {
    const bytes = typeof data === "string" ? encoder.encode(data) : data;
    this.chunks.push(bytes);
    this.length += bytes.byteLength;
  }

  /**
   * Escribe «N 0 obj … endobj» y registra su posición.
   * @param {number} id
   * @param {string} body
   * @param {Uint8Array} [stream]  Contenido binario del objeto, si es un flujo.
   */
  object(id, body, stream) {
    this.offsets[id] = this.length;
    this.write(`${id} 0 obj\n${body}\n`);
    if (stream !== undefined) {
      this.write("stream\n");
      this.write(stream);
      this.write("\nendstream\n");
    }
    this.write("endobj\n");
  }
}

/**
 * Arma el PDF.
 * Numeración de objetos: 1 catálogo, 2 árbol de páginas, 3 metadatos; luego,
 * por cada página: página, contenido, imagen y sus enlaces.
 * @param {readonly PdfPage[]} pages
 * @param {PdfOptions} options
 * @returns {Uint8Array<ArrayBuffer>}
 */
export function createPdf(pages, options) {
  if (pages.length === 0) {
    throw new Error("El PDF necesita al menos una página.");
  }
  const { pageWidthPt: width, pageHeightPt: height } = options;

  // Primero se reparten los números de objeto, para poder referenciarlos.
  let nextId = 4;
  const plan = pages.map((page) => {
    const pageId = nextId;
    const contentId = nextId + 1;
    const imageId = nextId + 2;
    const linkIds = page.links.map((_, index) => nextId + 3 + index);
    nextId += 3 + page.links.length;
    return { page, pageId, contentId, imageId, linkIds };
  });

  const pdf = new PdfBuffer();
  // La segunda línea, con bytes altos, avisa a los programas de que el archivo es binario.
  pdf.write("%PDF-1.4\n%âãÏÓ\n");

  pdf.object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  pdf.object(2, `<< /Type /Pages /Kids [${plan.map((entry) => `${entry.pageId} 0 R`).join(" ")}] /Count ${plan.length} >>`);
  pdf.object(3, `<< /Title ${pdfTextString(options.title)} /Producer (Panel Nua) >>`);

  for (const { page, pageId, contentId, imageId, linkIds } of plan) {
    // Píxeles → puntos. El PDF mide desde abajo a la izquierda; la imagen, desde arriba.
    const scaleX = width / page.pixelWidth;
    const scaleY = height / page.pixelHeight;

    const annots = linkIds.length === 0 ? "" : ` /Annots [${linkIds.map((id) => `${id} 0 R`).join(" ")}]`;
    pdf.object(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(width)} ${num(height)}] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R${annots} >>`);

    // Dibuja la imagen estirada a toda la página.
    const content = encoder.encode(`q\n${num(width)} 0 0 ${num(height)} 0 0 cm\n/Im0 Do\nQ\n`);
    pdf.object(contentId, `<< /Length ${content.byteLength} >>`, content);

    pdf.object(imageId, `<< /Type /XObject /Subtype /Image /Width ${page.pixelWidth} /Height ${page.pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.byteLength} >>`, page.jpeg);

    page.links.forEach((link, index) => {
      const x1 = link.x * scaleX;
      const x2 = (link.x + link.width) * scaleX;
      const y1 = height - (link.y + link.height) * scaleY;
      const y2 = height - link.y * scaleY;
      pdf.object(linkIds[index], `<< /Type /Annot /Subtype /Link /Rect [${num(x1)} ${num(y1)} ${num(x2)} ${num(y2)}] /Border [0 0 0] /A << /Type /Action /S /URI /URI ${pdfLiteral(link.url)} >> >>`);
    });
  }

  // Tabla de posiciones: cada línea mide exactamente 20 bytes.
  const xrefStart = pdf.length;
  let xref = `xref\n0 ${nextId}\n0000000000 65535 f \n`;
  for (let id = 1; id < nextId; id += 1) {
    xref += `${String(pdf.offsets[id]).padStart(10, "0")} 00000 n \n`;
  }
  pdf.write(xref);
  pdf.write(`trailer\n<< /Size ${nextId} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const out = new Uint8Array(pdf.length);
  let offset = 0;
  for (const chunk of pdf.chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}
