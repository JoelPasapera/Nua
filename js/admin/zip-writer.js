// @ts-check

/**
 * @file Creador de archivos ZIP, escrito desde cero.
 * Responsabilidad única: empaquetar archivos en un ZIP sin compresión (método
 * "store"), suficiente para fotos WebP que ya vienen comprimidas.
 *
 * Formato (APPNOTE de PKWARE), por cada archivo:
 *   cabecera local (30 B + nombre) + datos
 * y al final:
 *   directorio central (46 B + nombre por archivo) + registro de fin (22 B).
 * Los nombres van en UTF-8 (bit 11 de las banderas) para admitir tildes.
 */

/** Tabla CRC-32 (polinomio 0xEDB88320), calculada una sola vez. */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

/**
 * CRC-32 de unos bytes.
 * @param {Uint8Array} bytes
 * @returns {number} Entero sin signo de 32 bits.
 */
export function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Fecha y hora en formato MS-DOS, el que usa ZIP.
 * @param {Date} date
 * @returns {{ time: number, date: number }}
 */
function dosDateTime(date) {
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    date: ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

/**
 * @typedef {Object} ZipEntry
 * @property {string} path   Ruta dentro del ZIP, con "/" (p. ej. "data/catalogo.json").
 * @property {Blob} data
 */

/**
 * Crea el ZIP.
 * @param {readonly ZipEntry[]} entries
 * @param {Date} [now]
 * @returns {Promise<Blob>}
 */
export async function createZip(entries, now = new Date()) {
  const encoder = new TextEncoder();
  const { time, date } = dosDateTime(now);
  const UTF8_FLAG = 0x0800;

  /** @type {BlobPart[]} */
  const parts = [];
  /** @type {Uint8Array<ArrayBuffer>[]} */
  const central = [];
  let offset = 0;

  for (const entry of entries) {
    const name = encoder.encode(entry.path);
    const data = new Uint8Array(await entry.data.arrayBuffer());
    const crc = crc32(data);

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); // firma de cabecera local
    local.setUint16(4, 20, true); // versión necesaria (2.0)
    local.setUint16(6, UTF8_FLAG, true);
    local.setUint16(8, 0, true); // método: sin compresión
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true); // tamaño comprimido
    local.setUint32(22, data.length, true); // tamaño original
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true); // campo extra
    parts.push(local.buffer, name, data);

    const record = new DataView(new ArrayBuffer(46));
    record.setUint32(0, 0x02014b50, true); // firma del directorio central
    record.setUint16(4, 20, true); // versión que lo creó
    record.setUint16(6, 20, true); // versión necesaria
    record.setUint16(8, UTF8_FLAG, true);
    record.setUint16(10, 0, true);
    record.setUint16(12, time, true);
    record.setUint16(14, date, true);
    record.setUint32(16, crc, true);
    record.setUint32(20, data.length, true);
    record.setUint32(24, data.length, true);
    record.setUint16(28, name.length, true);
    record.setUint16(30, 0, true); // extra
    record.setUint16(32, 0, true); // comentario
    record.setUint16(34, 0, true); // disco
    record.setUint16(36, 0, true); // atributos internos
    record.setUint32(38, 0, true); // atributos externos
    record.setUint32(42, offset, true); // posición de la cabecera local
    const centralEntry = new Uint8Array(46 + name.length);
    centralEntry.set(new Uint8Array(record.buffer), 0);
    centralEntry.set(name, 46);
    central.push(centralEntry);

    offset += 30 + name.length + data.length;
  }

  const centralSize = central.reduce((sum, chunk) => sum + chunk.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); // firma de fin
  end.setUint16(4, 0, true);
  end.setUint16(6, 0, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  end.setUint16(20, 0, true);

  return new Blob([...parts, ...central, end.buffer], { type: "application/zip" });
}
