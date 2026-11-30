// @ts-check

/**
 * @file Métricas de las fuentes estándar del PDF (Helvetica y Helvetica-Bold).
 * Responsabilidad única: saber cuánto mide un texto para alinearlo a la
 * derecha y partirlo en líneas, y convertirlo a la codificación WinAnsi que
 * usan esas fuentes (cubre tildes, eñes, ¿¡, °, ×, comillas y rayas).
 *
 * Los anchos son los de las métricas oficiales de Adobe (archivos AFM), en
 * milésimas del tamaño de la fuente, para los códigos 32 a 255 de WinAnsi.
 * Generados una vez con tools/generar-metricas-pdf.py; las fuentes estándar
 * no cambian, así que la tabla tampoco.
 */

/** @typedef {"Helvetica" | "Helvetica-Bold"} PdfFont */

const FIRST_CODE = 32;

/** @type {Readonly<Record<PdfFont, readonly number[]>>} */
const WIDTHS = Object.freeze({
  Helvetica: Object.freeze([
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 761,
  556, 0, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0,
  0, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 0, 500, 667,
  278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333,
  400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611,
  667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278,
  722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
  556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500,
  ]),
  "Helvetica-Bold": Object.freeze([
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 761,
  556, 0, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0,
  0, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 0, 500, 667,
  278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333,
  400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611,
  722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278,
  722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
  556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278,
  611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556,
  ]),
});

/** Caracteres Unicode que WinAnsi guarda entre 0x80 y 0x9F. */
const WIN_ANSI_EXTRA = Object.freeze(new Map([
  [0x20ac, 0x80], [0x201a, 0x82], [0x0192, 0x83], [0x201e, 0x84], [0x2026, 0x85], [0x2020, 0x86],
  [0x2021, 0x87], [0x02c6, 0x88], [0x2030, 0x89], [0x0160, 0x8a], [0x2039, 0x8b], [0x0152, 0x8c],
  [0x017d, 0x8e], [0x2018, 0x91], [0x2019, 0x92], [0x201c, 0x93], [0x201d, 0x94], [0x2022, 0x95],
  [0x2013, 0x96], [0x2014, 0x97], [0x02dc, 0x98], [0x2122, 0x99], [0x0161, 0x9a], [0x203a, 0x9b],
  [0x0153, 0x9c], [0x017e, 0x9e], [0x0178, 0x9f],
]));

/** Código WinAnsi de "?" (para lo que la fuente no tiene, como emojis). */
const FALLBACK = 0x3f;

/**
 * Código WinAnsi de un carácter.
 * @param {number} codePoint
 * @returns {number}
 */
function winAnsiCode(codePoint) {
  if (codePoint === 0x09 || codePoint === 0x0a || codePoint === 0x0d) {
    return 0x20;
  }
  if ((codePoint >= 0x20 && codePoint <= 0x7e) || (codePoint >= 0xa0 && codePoint <= 0xff)) {
    return codePoint;
  }
  return WIN_ANSI_EXTRA.get(codePoint) ?? FALLBACK;
}

/**
 * Texto como bytes WinAnsi.
 * @param {string} text
 * @returns {number[]}
 */
export function toWinAnsi(text) {
  /** @type {number[]} */
  const bytes = [];
  for (const char of text.normalize("NFC")) {
    bytes.push(winAnsiCode(/** @type {number} */ (char.codePointAt(0))));
  }
  return bytes;
}

/**
 * Ancho de un texto en puntos.
 * @param {string} text
 * @param {PdfFont} font
 * @param {number} size  Tamaño de la fuente en puntos.
 * @returns {number}
 */
export function textWidth(text, font, size) {
  const widths = WIDTHS[font];
  let total = 0;
  for (const code of toWinAnsi(text)) {
    total += widths[code - FIRST_CODE] ?? 0;
  }
  return (total * size) / 1000;
}

/**
 * Parte un texto en líneas que no pasen de `maxWidth` (por palabras; una palabra
 * más larga que la línea se corta).
 * @param {string} text
 * @param {PdfFont} font
 * @param {number} size
 * @param {number} maxWidth
 * @returns {string[]}
 */
export function wrapText(text, font, size, maxWidth) {
  /** @type {string[]} */
  const lines = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let current = "";
    for (const word of paragraph.split(/\s+/).filter((part) => part !== "")) {
      const candidate = current === "" ? word : `${current} ${word}`;
      if (textWidth(candidate, font, size) <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current !== "") {
        lines.push(current);
      }
      current = word;
      // Palabra que sola no cabe: se corta por caracteres.
      while (textWidth(current, font, size) > maxWidth && current.length > 1) {
        let cut = current.length - 1;
        while (cut > 1 && textWidth(current.slice(0, cut), font, size) > maxWidth) {
          cut -= 1;
        }
        lines.push(current.slice(0, cut));
        current = current.slice(cut);
      }
    }
    lines.push(current);
  }
  return lines;
}
