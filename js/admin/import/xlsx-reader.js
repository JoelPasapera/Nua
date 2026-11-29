// @ts-check

/**
 * @file Lector de hojas de Excel (.xlsx), hecho desde cero.
 * Responsabilidad única: devolver las celdas de la primera hoja como una
 * tabla de textos, sin formato.
 *
 * Un .xlsx es un ZIP con XML: el libro (qué hojas hay), los textos
 * compartidos (cada texto se guarda una vez) y cada hoja con sus celdas.
 * Ese XML lo genera una máquina con una forma muy regular, así que se lee con
 * expresiones regulares acotadas en lugar de un analizador XML completo; así
 * también funciona en Node para las pruebas.
 */

import { readZipTexts } from "../../lib/zip-reader.js";

/** Entidades XML predefinidas y numéricas. */
const ENTITY = /&(?:#(\d+)|#x([0-9a-fA-F]+)|(amp|lt|gt|quot|apos));/g;
const NAMED = /** @type {const} */ ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" });

/**
 * @param {string} text
 * @returns {string}
 */
export function decodeXml(text) {
  return text.replace(ENTITY, (_, dec, hex, name) => {
    if (dec !== undefined) {
      return String.fromCodePoint(Number(dec));
    }
    if (hex !== undefined) {
      return String.fromCodePoint(parseInt(hex, 16));
    }
    return NAMED[/** @type {keyof typeof NAMED} */ (name)];
  });
}

/**
 * Todo el texto de los <t> de un fragmento (un texto puede venir en varios «runs» con formato).
 * Se quitan antes las guías fonéticas (<rPh>), que no son parte del texto.
 * @param {string} fragment
 * @returns {string}
 */
function textOf(fragment) {
  const clean = fragment.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
  let text = "";
  for (const match of clean.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) {
    text += match[1];
  }
  return decodeXml(text);
}

/**
 * "AB12" → 27 (columna, desde 0).
 * @param {string} ref
 * @returns {number}
 */
export function columnIndex(ref) {
  let index = 0;
  for (const char of ref.replace(/\d+$/, "").toUpperCase()) {
    index = index * 26 + (char.charCodeAt(0) - 64);
  }
  return index - 1;
}

/**
 * Valor de un atributo dentro de una etiqueta.
 * @param {string} tag
 * @param {string} name
 * @returns {string | null}
 */
function attribute(tag, name) {
  const match = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return match === null ? null : decodeXml(match[1]);
}

/**
 * Ruta de la primera hoja según el libro y sus relaciones.
 * @param {Map<string, string>} parts
 * @returns {string}
 */
function firstSheetPath(parts) {
  const fallback = "xl/worksheets/sheet1.xml";
  const workbook = parts.get("xl/workbook.xml");
  const rels = parts.get("xl/_rels/workbook.xml.rels");
  if (workbook === undefined || rels === undefined) {
    return fallback;
  }
  const sheetTag = /<sheet\b[^>]*>/.exec(workbook)?.[0];
  const relId = sheetTag === undefined ? null : attribute(sheetTag, "r:id");
  if (relId === null) {
    return fallback;
  }
  for (const rel of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    if (attribute(rel[0], "Id") === relId) {
      const target = attribute(rel[0], "Target") ?? "";
      return target.startsWith("/") ? target.slice(1) : `xl/${target}`;
    }
  }
  return fallback;
}

/**
 * Filas de una hoja como tabla de textos (las celdas vacías quedan como "").
 * @param {string} sheetXml
 * @param {readonly string[]} shared  Textos compartidos.
 * @returns {string[][]}
 */
export function parseSheet(sheetXml, shared) {
  /** @type {string[][]} */
  const rows = [];
  for (const rowMatch of sheetXml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const rowNumber = Number(attribute(rowMatch[1], "r") ?? rows.length + 1);
    /** @type {string[]} */
    const cells = [];
    let next = 0;
    // Celdas con contenido; las vacías vienen como <c .../> y se saltan.
    for (const cellMatch of rowMatch[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cellMatch[1];
      const body = cellMatch[2] ?? "";
      const ref = attribute(attrs, "r");
      const column = ref === null ? next : columnIndex(ref);
      next = column + 1;
      const type = attribute(attrs, "t");
      const raw = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];

      let value = "";
      if (type === "s" && raw !== undefined) {
        value = shared[Number(raw)] ?? "";
      } else if (type === "inlineStr") {
        value = textOf(body);
      } else if (type === "b") {
        value = raw === "1" ? "VERDADERO" : "FALSO";
      } else if (raw !== undefined) {
        value = decodeXml(raw);
      }
      while (cells.length < column) {
        cells.push("");
      }
      cells[column] = value.trim();
    }
    // Las filas que Excel salta (todas vacías) se rellenan para conservar los números de fila.
    while (rows.length < rowNumber - 1) {
      rows.push([]);
    }
    rows.push(cells);
  }
  return rows;
}

/**
 * Lee la primera hoja de un .xlsx.
 * @param {Uint8Array} bytes
 * @returns {Promise<string[][]>}
 */
export async function readXlsx(bytes) {
  const parts = await readZipTexts(bytes, (name) => name.startsWith("xl/") && name.endsWith(".xml") || name.endsWith(".rels"));
  const sharedXml = parts.get("xl/sharedStrings.xml") ?? "";
  const shared = [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((match) => textOf(match[1]));
  const sheet = parts.get(firstSheetPath(parts));
  if (sheet === undefined) {
    throw new Error("No se encontró ninguna hoja en el archivo de Excel.");
  }
  return parseSheet(sheet, shared);
}
