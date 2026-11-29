// @ts-check

/**
 * @file Utilidades de bajo nivel para hablar con Git.
 * Responsabilidad única: calcular el identificador que Git le da a un archivo
 * y codificar bytes en base64 para enviarlos a la API de GitHub.
 * Funciones puras, sin DOM ni red: se prueban en Node.
 *
 * Por qué calcular el identificador aquí: Git nombra cada archivo con
 * SHA-1("blob <tamaño>\0" + contenido). Si el identificador que calculamos ya
 * está en el repositorio, ese archivo exacto ya está subido y no hace falta
 * enviarlo otra vez. Así, publicar un cambio de precio solo sube el JSON.
 */

const encoder = new TextEncoder();

/** Tamaño de cada trozo al pasar bytes a texto: evita desbordar la pila de argumentos. */
const BASE64_CHUNK = 0x8000;

/**
 * Pasa un ArrayBuffer a texto hexadecimal en minúsculas.
 * @param {ArrayBuffer} buffer
 * @returns {string}
 */
function toHex(buffer) {
  const bytes = new Uint8Array(buffer);
  let hex = "";
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, "0");
  }
  return hex;
}

/**
 * Identificador Git ("blob sha") de un contenido: el mismo que mostraría
 * `git hash-object`.
 * @param {Uint8Array} content
 * @returns {Promise<string>} 40 caracteres hexadecimales.
 */
export async function gitBlobSha(content) {
  const header = encoder.encode(`blob ${content.byteLength}\0`);
  const joined = new Uint8Array(header.byteLength + content.byteLength);
  joined.set(header, 0);
  joined.set(content, header.byteLength);
  const digest = await crypto.subtle.digest("SHA-1", joined);
  return toHex(digest);
}

/**
 * Codifica bytes en base64 (lo que pide la API de GitHub para archivos binarios).
 * Se procesa por trozos porque String.fromCharCode con millones de argumentos
 * revienta la pila en fotos grandes.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export function bytesToBase64(bytes) {
  let binary = "";
  for (let start = 0; start < bytes.byteLength; start += BASE64_CHUNK) {
    const chunk = bytes.subarray(start, start + BASE64_CHUNK);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/**
 * Decodifica base64 a texto UTF-8 (la API devuelve así el contenido de los archivos).
 * Ignora los saltos de línea que GitHub intercala cada 60 caracteres.
 * @param {string} base64
 * @returns {string}
 */
export function base64ToText(base64) {
  const binary = atob(base64.replace(/\s+/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}
