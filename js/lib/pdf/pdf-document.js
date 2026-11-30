// @ts-check

/**
 * @file Escritor de PDF vectorial mínimo, hecho desde cero.
 * Responsabilidad única: convertir páginas dibujadas con operaciones simples
 * (texto, líneas, rectángulos, imágenes JPEG y enlaces) en un PDF 1.4 válido.
 *
 * El texto usa las fuentes estándar Helvetica y Helvetica-Bold (todos los
 * lectores de PDF las traen), así que no hay que incrustar fuentes: una
 * cotización de una página pesa unos pocos KB y se imprime nítida.
 * Las coordenadas de la API son en puntos desde la esquina superior
 * izquierda, como en una pantalla; aquí se pasan al sistema del PDF
 * (origen abajo a la izquierda). Sin DOM: se prueba en Node y con qpdf.
 */

import { toWinAnsi } from "./font-metrics.js";

/** @typedef {import("./font-metrics.js").PdfFont} PdfFont */
/** @typedef {readonly [number, number, number]} Rgb  Componentes de 0 a 1. */

/** A4 en puntos (1 pt = 1/72 de pulgada). */
export const A4 = Object.freeze({ width: 595.28, height: 841.89 });

/** Nombre interno de cada fuente en los recursos de la página. */
const FONT_KEYS = Object.freeze({ Helvetica: "F1", "Helvetica-Bold": "F2" });

/**
 * Imagen JPEG que se puede dibujar en las páginas.
 * @typedef {Object} PdfImage
 * @property {Uint8Array} jpeg
 * @property {number} pixelWidth
 * @property {number} pixelHeight
 */

/**
 * Número sin notación exponencial y con como mucho dos decimales.
 * @param {number} value
 * @returns {string}
 */
function num(value) {
  return Number(value.toFixed(2)).toString();
}

/**
 * Color de relleno o de trazo.
 * @param {Rgb} color
 * @param {"rg" | "RG"} operator
 * @returns {string}
 */
function colorOp(color, operator) {
  return `${color.map((part) => num(part)).join(" ")} ${operator}`;
}

/**
 * Texto en hexadecimal WinAnsi (sin problemas de escape con paréntesis o barras).
 * @param {string} text
 * @returns {string}
 */
function hexText(text) {
  return `<${toWinAnsi(text).map((byte) => byte.toString(16).padStart(2, "0")).join("")}>`;
}

/**
 * Texto en UTF-16BE para los metadatos (título y autor admiten tildes).
 * @param {string} text
 * @returns {string}
 */
function metadataText(text) {
  let hex = "FEFF";
  for (let index = 0; index < text.length; index += 1) {
    hex += text.charCodeAt(index).toString(16).padStart(4, "0").toUpperCase();
  }
  return `<${hex}>`;
}

/** Una página: acumula operaciones de dibujo y enlaces. */
export class PdfPage {
  /**
   * @param {number} width   Puntos.
   * @param {number} height  Puntos.
   */
  constructor(width = A4.width, height = A4.height) {
    this.width = width;
    this.height = height;
    /** @type {string[]} */
    this.ops = [];
    /** @type {{ x: number, y: number, width: number, height: number, url: string }[]} */
    this.links = [];
    /** @type {Set<string>} */
    this.images = new Set();
  }

  /**
   * Y de la API (desde arriba) a Y del PDF (desde abajo).
   * @param {number} y
   * @returns {number}
   */
  flip(y) {
    return this.height - y;
  }

  /**
   * Escribe un texto con su línea base en `y`.
   * @param {string} text
   * @param {number} x
   * @param {number} y
   * @param {PdfFont} font
   * @param {number} size
   * @param {Rgb} [color]
   * @returns {void}
   */
  text(text, x, y, font, size, color = [0, 0, 0]) {
    if (text === "") {
      return;
    }
    this.ops.push(
      "BT",
      colorOp(color, "rg"),
      `/${FONT_KEYS[font]} ${num(size)} Tf`,
      `${num(x)} ${num(this.flip(y))} Td`,
      `${hexText(text)} Tj`,
      "ET",
    );
  }

  /**
   * Línea recta.
   * @param {number} x1
   * @param {number} y1
   * @param {number} x2
   * @param {number} y2
   * @param {number} lineWidth
   * @param {Rgb} [color]
   * @returns {void}
   */
  line(x1, y1, x2, y2, lineWidth, color = [0, 0, 0]) {
    this.ops.push(
      colorOp(color, "RG"),
      `${num(lineWidth)} w`,
      `${num(x1)} ${num(this.flip(y1))} m ${num(x2)} ${num(this.flip(y2))} l S`,
    );
  }

  /**
   * Rectángulo relleno y/o con borde. (x, y) es la esquina superior izquierda.
   * @param {number} x
   * @param {number} y
   * @param {number} width
   * @param {number} height
   * @param {{ fill?: Rgb, stroke?: Rgb, lineWidth?: number }} style
   * @returns {void}
   */
  rect(x, y, width, height, style) {
    const path = `${num(x)} ${num(this.flip(y + height))} ${num(width)} ${num(height)} re`;
    if (style.fill !== undefined) {
      this.ops.push(colorOp(style.fill, "rg"));
    }
    if (style.stroke !== undefined) {
      this.ops.push(colorOp(style.stroke, "RG"), `${num(style.lineWidth ?? 0.5)} w`);
    }
    let paint = "S";
    if (style.fill !== undefined) {
      paint = style.stroke === undefined ? "f" : "B";
    }
    this.ops.push(`${path} ${paint}`);
  }

  /**
   * Dibuja una imagen registrada en el documento.
   * @param {string} name
   * @param {number} x
   * @param {number} y
   * @param {number} width
   * @param {number} height
   * @returns {void}
   */
  image(name, x, y, width, height) {
    if (!/^[A-Za-z0-9]+$/.test(name)) {
      throw new Error("Nombre de imagen no válido.");
    }
    this.images.add(name);
    this.ops.push("q", `${num(width)} 0 0 ${num(height)} ${num(x)} ${num(this.flip(y + height))} cm`, `/${name} Do`, "Q");
  }

  /**
   * Zona que abre una dirección al tocarla.
   * @param {number} x
   * @param {number} y
   * @param {number} width
   * @param {number} height
   * @param {string} url  https:, mailto: o tel:, en ASCII.
   * @returns {void}
   */
  link(x, y, width, height, url) {
    if (!/^(https:\/\/|mailto:|tel:)[\x21-\x7e]+$/.test(url)) {
      throw new Error("Enlace no válido para el PDF.");
    }
    this.links.push({ x, y, width, height, url });
  }
}

const encoder = new TextEncoder();

/** Acumula bytes y recuerda dónde empieza cada objeto (para la tabla xref). */
class PdfBuffer {
  constructor() {
    /** @type {Uint8Array[]} */
    this.chunks = [];
    this.length = 0;
    /** @type {number[]} */
    this.offsets = [0];
  }

  /** @param {string | Uint8Array} data */
  write(data) {
    const bytes = typeof data === "string" ? encoder.encode(data) : data;
    this.chunks.push(bytes);
    this.length += bytes.byteLength;
  }

  /**
   * @param {number} id
   * @param {string} body
   * @param {Uint8Array} [stream]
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

  /** @returns {Uint8Array<ArrayBuffer>} */
  bytes() {
    const out = new Uint8Array(this.length);
    let position = 0;
    for (const chunk of this.chunks) {
      out.set(chunk, position);
      position += chunk.byteLength;
    }
    return out;
  }
}

/**
 * @typedef {Object} DocumentOptions
 * @property {string} title
 * @property {string} author
 * @property {Date} [created]
 */

/**
 * Fecha del PDF: "D:20261130112600Z".
 * @param {Date} date
 * @returns {string}
 */
function pdfDate(date) {
  return `D:${date.toISOString().replace(/[-:T]/g, "").slice(0, 14)}Z`;
}

/**
 * Arma el PDF.
 * Objetos: 1 catálogo, 2 árbol de páginas, 3 metadatos, 4 y 5 fuentes,
 * luego las imágenes y, por cada página, la página, su contenido y sus enlaces.
 * @param {readonly PdfPage[]} pages
 * @param {ReadonlyMap<string, PdfImage>} images
 * @param {DocumentOptions} options
 * @returns {Uint8Array<ArrayBuffer>}
 */
export function createVectorPdf(pages, images, options) {
  if (pages.length === 0) {
    throw new Error("El PDF necesita al menos una página.");
  }
  let nextId = 6;
  /** @type {Map<string, number>} */
  const imageIds = new Map();
  for (const name of images.keys()) {
    imageIds.set(name, nextId);
    nextId += 1;
  }
  const plan = pages.map((page) => {
    for (const name of page.images) {
      if (!imageIds.has(name)) {
        throw new Error(`Falta la imagen ${name}.`);
      }
    }
    const pageId = nextId;
    const contentId = nextId + 1;
    const linkIds = page.links.map((_, index) => nextId + 2 + index);
    nextId += 2 + page.links.length;
    return { page, pageId, contentId, linkIds };
  });

  const pdf = new PdfBuffer();
  // Cabecera con bytes no ASCII: indica a los programas que el archivo es binario.
  pdf.write("%PDF-1.4\n%âãÏÓ\n");
  pdf.object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  pdf.object(2, `<< /Type /Pages /Kids [${plan.map((item) => `${item.pageId} 0 R`).join(" ")}] /Count ${plan.length} >>`);
  pdf.object(3, `<< /Title ${metadataText(options.title)} /Author ${metadataText(options.author)} /Producer ${metadataText("Núa")} /CreationDate (${pdfDate(options.created ?? new Date())}) >>`);
  pdf.object(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  pdf.object(5, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

  for (const [name, image] of images) {
    pdf.object(
      /** @type {number} */ (imageIds.get(name)),
      `<< /Type /XObject /Subtype /Image /Width ${image.pixelWidth} /Height ${image.pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.jpeg.byteLength} >>`,
      image.jpeg,
    );
  }

  for (const { page, pageId, contentId, linkIds } of plan) {
    const xobjects = [...page.images].map((name) => `/${name} ${imageIds.get(name)} 0 R`).join(" ");
    const annots = linkIds.length === 0 ? "" : ` /Annots [${linkIds.map((id) => `${id} 0 R`).join(" ")}]`;
    pdf.object(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(page.width)} ${num(page.height)}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >>${xobjects === "" ? "" : ` /XObject << ${xobjects} >>`} >> /Contents ${contentId} 0 R${annots} >>`);
    const content = encoder.encode(page.ops.join("\n"));
    pdf.object(contentId, `<< /Length ${content.byteLength} >>`, content);
    page.links.forEach((link, index) => {
      const x1 = num(link.x);
      const y1 = num(page.flip(link.y + link.height));
      const x2 = num(link.x + link.width);
      const y2 = num(page.flip(link.y));
      pdf.object(/** @type {number} */ (linkIds[index]), `<< /Type /Annot /Subtype /Link /Rect [${x1} ${y1} ${x2} ${y2}] /Border [0 0 0] /A << /S /URI /URI (${link.url.replace(/[\\()]/g, (char) => `\\${char}`)}) >> >>`);
    });
  }

  const xrefStart = pdf.length;
  const count = pdf.offsets.length;
  pdf.write(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id += 1) {
    pdf.write(`${String(pdf.offsets[id]).padStart(10, "0")} 00000 n \n`);
  }
  pdf.write(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);
  return pdf.bytes();
}
