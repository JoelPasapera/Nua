// @ts-check

/**
 * @file Datos de contacto y de pago de la tienda.
 * Responsabilidad única: leer, validar y escribir data/tienda.json, donde viven
 * el número de WhatsApp que recibe los pedidos y los datos de Yape.
 *
 * Están en un JSON (y no en el código) para que se cambien desde el panel,
 * igual que los productos. Si el archivo falta o está mal, la tienda usa los
 * valores por defecto en lugar de romperse.
 */

/**
 * @typedef {Object} YapeSettings
 * @property {string} number   Celular de Yape, 9 dígitos ("916669004").
 * @property {string} holder   Nombre que el cliente verá en Yape al pagar.
 * @property {string | null} qr Ruta de la imagen del QR de Yape, o null si aún no se subió.
 */

/**
 * @typedef {Object} PaymentSettings
 * @property {boolean} mercadoPago  Muestra «Pagar en línea» (requiere MP_ACCESS_TOKEN en Cloudflare).
 */

/**
 * @typedef {Object} StoreSettings
 * @property {string} whatsapp  Número que recibe los pedidos, con código de país y sin "+" ("51916669004").
 * @property {YapeSettings} yape
 * @property {PaymentSettings} pagos
 */

/** Valores por defecto de Núa. */
/** @type {Readonly<StoreSettings>} */
export const DEFAULT_SETTINGS = Object.freeze({
  whatsapp: "51916669004",
  yape: Object.freeze({ number: "916669004", holder: "Joel Pasapera", qr: null }),
  // Apagado hasta que la cuenta de Mercado Pago y la clave en Cloudflare estén listas.
  pagos: Object.freeze({ mercadoPago: false }),
});

/** Código de país de Perú: se añade si el número tiene solo 9 dígitos. */
const PERU_CODE = "51";

/**
 * Deja solo los dígitos de un teléfono: "+51 916 669 004" → "51916669004".
 * @param {string} value
 * @returns {string}
 */
export function onlyDigits(value) {
  return value.replace(/\D+/g, "");
}

/**
 * Número de WhatsApp listo para wa.me: con código de país y sin símbolos.
 * Un celular peruano de 9 dígitos recibe el 51 delante.
 * @param {string} value
 * @returns {string}
 */
export function normalizeWhatsApp(value) {
  const digits = onlyDigits(value);
  if (digits.length === 9) {
    return PERU_CODE + digits;
  }
  return digits;
}

/**
 * Celular de Yape sin código de país: "+51 916 669 004" → "916669004".
 * @param {string} value
 * @returns {string}
 */
export function normalizeYapeNumber(value) {
  const digits = onlyDigits(value);
  if (digits.length === 11 && digits.startsWith(PERU_CODE)) {
    return digits.slice(PERU_CODE.length);
  }
  return digits;
}

/**
 * Número de 9 dígitos agrupado para leerlo fácil: "916 669 004".
 * @param {string} digits
 * @returns {string}
 */
export function formatPhone(digits) {
  return digits.replace(/^(\d{3})(\d{3})(\d{3})$/, "$1 $2 $3");
}

/**
 * Problemas que impiden guardar los datos (lista vacía = todo bien).
 * @param {StoreSettings} settings
 * @returns {string[]}
 */
export function validateSettings(settings) {
  /** @type {string[]} */
  const issues = [];
  if (!/^\d{10,15}$/.test(settings.whatsapp)) {
    issues.push("El número de WhatsApp debe tener código de país, por ejemplo 51 916 669 004.");
  }
  if (!/^9\d{8}$/.test(settings.yape.number)) {
    issues.push("El celular de Yape debe tener 9 dígitos y empezar por 9.");
  }
  if (settings.yape.holder.trim() === "") {
    issues.push("Escribe el nombre que aparece en tu Yape, para que el cliente confirme a quién paga.");
  }
  return issues;
}

/**
 * Convierte el JSON leído en datos válidos; lo que falte o esté mal toma el valor por defecto.
 * @param {unknown} data
 * @returns {StoreSettings}
 */
export function parseSettings(data) {
  const record = typeof data === "object" && data !== null ? /** @type {Record<string, unknown>} */ (data) : {};
  const yape = typeof record.yape === "object" && record.yape !== null ? /** @type {Record<string, unknown>} */ (record.yape) : {};
  const pagos = typeof record.pagos === "object" && record.pagos !== null ? /** @type {Record<string, unknown>} */ (record.pagos) : {};

  const whatsapp = typeof record.whatsapp === "string" ? normalizeWhatsApp(record.whatsapp) : DEFAULT_SETTINGS.whatsapp;
  const number = typeof yape.number === "string" ? normalizeYapeNumber(yape.number) : DEFAULT_SETTINGS.yape.number;
  const holder = typeof yape.holder === "string" && yape.holder.trim() !== "" ? yape.holder.trim() : DEFAULT_SETTINGS.yape.holder;
  const qr = typeof yape.qr === "string" && yape.qr.trim() !== "" ? yape.qr.trim() : null;

  return { whatsapp, yape: { number, holder, qr }, pagos: { mercadoPago: pagos.mercadoPago === true } };
}

/**
 * Texto de data/tienda.json.
 * @param {StoreSettings} settings
 * @returns {string}
 */
export function serializeSettings(settings) {
  return `${JSON.stringify(settings, null, 2)}\n`;
}

/**
 * Descarga los datos de la tienda. Nunca falla: si no se pueden leer, devuelve los de por defecto.
 * @param {string} url
 * @returns {Promise<StoreSettings>}
 */
export async function loadStoreSettings(url) {
  try {
    const response = await fetch(url, { headers: { Accept: "application/json" } });
    if (!response.ok) {
      return structuredClone(DEFAULT_SETTINGS);
    }
    return parseSettings(await response.json());
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}
