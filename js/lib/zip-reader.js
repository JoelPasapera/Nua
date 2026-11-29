// @ts-check

/**
 * @file Lector de archivos ZIP, hecho desde cero.
 * Responsabilidad única: listar y extraer los archivos de un ZIP (por ejemplo,
 * un .xlsx de Excel, que es un ZIP con XML dentro).
 *
 * Lee el «directorio central» del final del archivo, que tiene los tamaños
 * correctos de cada entrada (los encabezados locales pueden traerlos en cero).
 * Para descomprimir usa DecompressionStream("deflate-raw"), nativo en los
 * navegadores y en Node 18+: no hace falta ninguna librería.
 */

/** Firmas de los bloques del formato ZIP. */
const END_OF_CENTRAL_DIR = 0x06054b50;
const CENTRAL_FILE_HEADER = 0x02014b50;
const LOCAL_FILE_HEADER = 0x04034b50;

/** Métodos de compresión que se aceptan. */
const STORED = 0;
const DEFLATED = 8;

/** El comentario final del ZIP mide como mucho 65 535 bytes. */
const MAX_COMMENT = 0xffff;

/**
 * @typedef {Object} ZipEntryInfo
 * @property {string} name
 * @property {number} method
 * @property {number} compressedSize
 * @property {number} size
 * @property {number} localOffset
 */

/**
 * Busca el bloque final, que dice dónde empieza el directorio central.
 * @param {DataView} view
 * @returns {number} Posición del bloque.
 */
function findEndOfCentralDir(view) {
  const lowest = Math.max(0, view.byteLength - 22 - MAX_COMMENT);
  for (let offset = view.byteLength - 22; offset >= lowest; offset -= 1) {
    if (view.getUint32(offset, true) === END_OF_CENTRAL_DIR) {
      return offset;
    }
  }
  throw new Error("El archivo no es un ZIP válido (¿es un .xls antiguo? Guárdalo como .xlsx).");
}

/**
 * Lista las entradas del ZIP.
 * @param {Uint8Array} bytes
 * @returns {ZipEntryInfo[]}
 */
export function listZipEntries(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = findEndOfCentralDir(view);
  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();

  /** @type {ZipEntryInfo[]} */
  const entries = [];
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(offset, true) !== CENTRAL_FILE_HEADER) {
      throw new Error("El directorio del ZIP está dañado.");
    }
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const size = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    entries.push({ name, method, compressedSize, size, localOffset });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/**
 * Descomprime datos «deflate» sin cabecera.
 * @param {Uint8Array} data
 * @returns {Promise<Uint8Array>}
 */
async function inflateRaw(data) {
  const stream = new Blob([/** @type {Uint8Array<ArrayBuffer>} */ (data)]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * Extrae una entrada.
 * @param {Uint8Array} bytes  El ZIP completo.
 * @param {ZipEntryInfo} entry
 * @returns {Promise<Uint8Array>}
 */
export async function readZipEntry(bytes, entry) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const local = entry.localOffset;
  if (view.getUint32(local, true) !== LOCAL_FILE_HEADER) {
    throw new Error(`La entrada «${entry.name}» del ZIP está dañada.`);
  }
  const nameLength = view.getUint16(local + 26, true);
  const extraLength = view.getUint16(local + 28, true);
  const start = local + 30 + nameLength + extraLength;
  const data = bytes.subarray(start, start + entry.compressedSize);

  if (entry.method === STORED) {
    return data;
  }
  if (entry.method === DEFLATED) {
    return inflateRaw(data);
  }
  throw new Error(`El ZIP usa una compresión no admitida (método ${entry.method}).`);
}

/**
 * Lee las entradas de texto pedidas (las que no existan quedan fuera).
 * @param {Uint8Array} bytes
 * @param {(name: string) => boolean} wanted
 * @returns {Promise<Map<string, string>>}
 */
export async function readZipTexts(bytes, wanted) {
  const decoder = new TextDecoder();
  /** @type {Map<string, string>} */
  const texts = new Map();
  for (const entry of listZipEntries(bytes)) {
    if (wanted(entry.name)) {
      texts.set(entry.name, decoder.decode(await readZipEntry(bytes, entry)));
    }
  }
  return texts;
}
