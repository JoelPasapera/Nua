// @ts-check

/**
 * @file Escritor de libros de Excel (.xlsx), hecho desde cero.
 * Responsabilidad única: crear un .xlsx de una o varias hojas, cada una con
 * encabezado en negrita fijo arriba, números con dos decimales y anchos de
 * columna.
 *
 * Usa el escritor de ZIP propio (zip-writer.js); Excel, LibreOffice y Google
 * Sheets abren ZIP sin comprimir sin problema.
 */

import { createZip } from "../zip-writer.js";

/**
 * @typedef {string | number | null} CellValue  null = celda vacía.
 */

/**
 * @typedef {Object} SheetOptions
 * @property {string} sheetName
 * @property {readonly number[]} [widths]          Ancho de cada columna, en caracteres.
 * @property {ReadonlySet<number>} [moneyColumns]  Columnas que se muestran con dos decimales.
 */

/**
 * Una hoja de un libro de varias.
 * @typedef {Object} SheetSpec
 * @property {string} name                             Nombre de la pestaña.
 * @property {readonly (readonly CellValue[])[]} rows  La primera fila es el encabezado.
 * @property {readonly number[]} [widths]              Ancho de cada columna, en caracteres.
 * @property {ReadonlySet<number>} [moneyColumns]      Columnas que se muestran con dos decimales.
 */

/** Largo máximo del nombre de una pestaña en Excel. */
const TAB_NAME_MAX = 31;

/** Caracteres que Excel no admite en el nombre de una pestaña. */
const TAB_NAME_FORBIDDEN = /[\\/?*[\]:]/g;

/**
 * Caracteres que el XML no admite ni siquiera escapados: los de control (salvo
 * el tabulador y los saltos de línea) y los dos «no caracteres» U+FFFE y U+FFFF.
 * Uno solo deja el libro entero ilegible, y en una copia de pedidos o de
 * reclamos el texto lo escribe un cliente: se quitan.
 */
const XML_FORBIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

/**
 * @param {string} text
 * @returns {string}
 */
function escapeXml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(XML_FORBIDDEN, "");
}

/**
 * 0 → "A", 27 → "AB".
 * @param {number} index
 * @returns {string}
 */
export function columnName(index) {
  let name = "";
  let n = index + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

/** Estilos: 0 normal, 1 encabezado en negrita, 2 número con dos decimales (formato 2 = "0.00"). */
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

/**
 * Nombres de pestaña válidos para Excel y sin repetir, en el orden de las hojas.
 * @param {readonly string[]} names
 * @returns {string[]}
 */
export function tabNames(names) {
  /** @type {string[]} */
  const used = [];
  for (const name of names) {
    const clean = name.replace(TAB_NAME_FORBIDDEN, " ").trim().slice(0, TAB_NAME_MAX);
    const base = clean === "" ? "Hoja" : clean;
    let candidate = base;
    // Excel compara los nombres sin distinguir mayúsculas: «Pedidos» y «pedidos» chocan.
    for (let copy = 2; used.some((other) => other.toLowerCase() === candidate.toLowerCase()); copy += 1) {
      const suffix = ` (${copy})`;
      candidate = `${base.slice(0, TAB_NAME_MAX - suffix.length)}${suffix}`;
    }
    used.push(candidate);
  }
  return used;
}

/**
 * @param {readonly (readonly CellValue[])[]} rows  La primera fila es el encabezado.
 * @param {Pick<SheetSpec, "widths" | "moneyColumns">} options
 * @returns {string}
 */
function sheetXml(rows, options) {
  const cols = options.widths === undefined || options.widths.length === 0
    ? ""
    : `<cols>${options.widths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join("")}</cols>`;

  const body = rows.map((row, rowIndex) => {
    const cells = row.map((value, columnIndex) => {
      if (value === null || value === "") {
        return "";
      }
      const ref = `${columnName(columnIndex)}${rowIndex + 1}`;
      if (typeof value === "number") {
        // Excel no sabe guardar «infinito» ni «no es un número»: la celda queda vacía en lugar de estropear el libro.
        if (!Number.isFinite(value)) {
          return "";
        }
        const style = rowIndex > 0 && options.moneyColumns?.has(columnIndex) === true ? ' s="2"' : "";
        return `<c r="${ref}"${style}><v>${value}</v></c>`;
      }
      // Siempre como texto literal: algo que empiece por «=», «+», «-» o «@» no se convierte en fórmula.
      const style = rowIndex === 0 ? ' s="1"' : "";
      return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
    }).join("");
    return `<row r="${rowIndex + 1}">${cells}</row>`;
  }).join("");

  // El encabezado queda fijo al bajar por la hoja.
  const view = '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${view}${cols}<sheetData>${body}</sheetData></worksheet>`;
}

const XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const NS_PACKAGE_RELS = "http://schemas.openxmlformats.org/package/2006/relationships";
const NS_OFFICE_RELS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const NS_SHEET = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const TYPE_SHEET = "application/vnd.openxmlformats-officedocument.spreadsheetml";

/**
 * Crea un libro con las hojas dadas, en ese orden. La primera es la que se ve al abrirlo.
 * @param {readonly SheetSpec[]} sheets  Al menos una.
 * @returns {Promise<Blob>}
 */
export async function writeWorkbook(sheets) {
  if (sheets.length === 0) {
    throw new Error("Un libro de Excel necesita al menos una hoja.");
  }
  const names = tabNames(sheets.map((sheet) => sheet.name));

  // Cada hoja es un archivo xl/worksheets/sheetN.xml, declarado en tres sitios:
  // los tipos de contenido, la lista de hojas del libro y sus relaciones.
  const sheetTypes = sheets
    .map((_sheet, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="${TYPE_SHEET}.worksheet+xml"/>`)
    .join("");
  const sheetList = names
    .map((name, index) => `<sheet name="${escapeXml(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`)
    .join("");
  const sheetRels = sheets
    .map((_sheet, index) => `<Relationship Id="rId${index + 1}" Type="${NS_OFFICE_RELS}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`)
    .join("");
  const stylesRel = `<Relationship Id="rId${sheets.length + 1}" Type="${NS_OFFICE_RELS}/styles" Target="styles.xml"/>`;

  /** @type {Array<[string, string]>} */
  const files = [
    ["[Content_Types].xml", `${XML_HEADER}
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE_SHEET}.sheet.main+xml"/>${sheetTypes}<Override PartName="/xl/styles.xml" ContentType="${TYPE_SHEET}.styles+xml"/></Types>`],
    ["_rels/.rels", `${XML_HEADER}
<Relationships xmlns="${NS_PACKAGE_RELS}"><Relationship Id="rId1" Type="${NS_OFFICE_RELS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${XML_HEADER}
<workbook xmlns="${NS_SHEET}" xmlns:r="${NS_OFFICE_RELS}"><sheets>${sheetList}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${XML_HEADER}
<Relationships xmlns="${NS_PACKAGE_RELS}">${sheetRels}${stylesRel}</Relationships>`],
    ["xl/styles.xml", STYLES],
  ];
  sheets.forEach((sheet, index) => {
    files.push([`xl/worksheets/sheet${index + 1}.xml`, sheetXml(sheet.rows, sheet)]);
  });

  const zip = await createZip(files.map(([path, text]) => ({ path, data: new Blob([text]) })));
  return new Blob([zip], { type: `${TYPE_SHEET}.sheet` });
}

/**
 * Crea un libro de una sola hoja.
 * @param {readonly (readonly CellValue[])[]} rows
 * @param {SheetOptions} options
 * @returns {Promise<Blob>}
 */
export function writeXlsx(rows, options) {
  return writeWorkbook([{ name: options.sheetName, rows, widths: options.widths, moneyColumns: options.moneyColumns }]);
}
