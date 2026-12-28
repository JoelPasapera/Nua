// @ts-check

/**
 * @file Datos de contacto y de pago de la tienda.
 * Responsabilidad única: leer, validar y escribir data/tienda.json, donde viven
 * el número de WhatsApp que recibe los pedidos, los datos de Yape, lo que el
 * cliente debe saber para comprar (entregas, horario, pagos), los datos legales
 * y el texto con el que la portada presenta la tienda.
 *
 * Están en un JSON (y no en el código) para que se cambien desde el panel,
 * igual que los productos. Si el archivo falta o está mal, la tienda usa los
 * valores por defecto en lugar de romperse.
 */

import { DEFAULT_MAX_PER_LINE, MAX_PER_LINE_CAP } from "./commerce-rules.js";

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
 * Datos del proveedor que exige la hoja de reclamación (Libro de Reclamaciones).
 * @typedef {Object} LegalSettings
 * @property {string} businessName  Razón social; si es persona natural con negocio, su nombre completo.
 * @property {string} ruc           11 dígitos.
 * @property {string} address       Dirección del negocio (domicilio fiscal).
 * @property {string} email         Correo donde llegan los avisos de reclamos.
 */

/**
 * Datos de la cotización en PDF que el cliente descarga desde «Mi lista».
 * @typedef {Object} QuoteSettings
 * @property {number} validityDays  Días de validez (1 a 60).
 * @property {string} terms         Condiciones, una por línea (p. ej. «Precios incluyen IGV.»).
 */

/**
 * Lo que el cliente quiere saber antes de pedir: dónde y cuándo entrega la
 * tienda y cómo se paga. Texto libre, en una línea; lo que quede vacío no se
 * muestra (js/domain/purchase-info.js).
 * @typedef {Object} PurchaseSettings
 * @property {string} area      Zona de entrega ("Lima Metropolitana").
 * @property {string} shipping  Plazo y costo del envío ("De 24 a 48 horas. Desde S/ 8 según el distrito.").
 * @property {string} pickup    Recojo en persona ("Gratis en nuestro punto de entrega, previa coordinación.").
 * @property {string} hours     Horario de atención ("Lunes a sábado, de 9 a. m. a 7 p. m.").
 * @property {string} payment   Formas de pago ("Yape, Plin, transferencia o efectivo contra entrega.").
 */

/**
 * Stock que se descuenta solo con los pedidos (lo hace el panel, js/admin/stock/).
 * @typedef {Object} StockSettings
 * @property {boolean} auto         true: cada pedido pagado o entregado resta sus unidades del stock.
 * @property {string | null} since  Desde cuándo (fecha ISO): los pedidos anteriores no se descuentan. null si está apagado.
 */

/**
 * Cómo se presenta la tienda ante los buscadores.
 * @typedef {Object} SiteSettings
 * @property {string} url
 *   Dirección principal de la tienda ("https://nua.pe"), sin barra final. Vacía: la tienda usa
 *   la dirección con la que se la visita. Sirve cuando hay dominio propio: Google recibe siempre
 *   la misma dirección aunque la tienda siga respondiendo también en la de Cloudflare.
 * @property {string} googleVerification
 *   Código con el que Google Search Console comprueba que la tienda es tuya; vacío si no se usa.
 */

/**
 * Topes que la tienda pone a un pedido.
 * @typedef {Object} LimitSettings
 * @property {number} maxPerLine
 *   Máximo de unidades de un mismo producto (y variante) en una lista, aunque haya más stock.
 *   Entero entre 1 y MAX_PER_LINE_CAP. Lo aplican la tienda y el servidor al cobrar.
 */

/**
 * Cómo presenta la portada a la tienda: lo primero que lee quien entra.
 * @typedef {Object} HomeSettings
 * @property {string} heading
 *   Comienzo del titular ("Tu aseo de cada día,").
 * @property {string} highlight
 *   Final del titular, que va subrayado a mano ("hecho con cuidado"). Vacío: el titular va sin subrayado.
 * @property {string} lead
 *   Presentación, bajo el titular: qué vende la tienda y cómo se pide. También es lo que Google y
 *   WhatsApp muestran como descripción de la tienda.
 * @property {string} seoTitle
 *   Título de la pestaña y del resultado de Google. Vacío: el de fábrica (js/domain/seo-text.js).
 */

/**
 * @typedef {Object} StoreSettings
 * @property {string} whatsapp  Número que recibe los pedidos, con código de país y sin "+" ("51916669004").
 * @property {YapeSettings} yape
 * @property {PaymentSettings} pagos
 * @property {PurchaseSettings} purchase
 * @property {StockSettings} stock
 * @property {LegalSettings} legal
 * @property {QuoteSettings} quote
 * @property {SiteSettings} site
 * @property {HomeSettings} home
 * @property {LimitSettings} limits
 */

/** Largo máximo de cada dato de compra: una línea que se lee de un vistazo. */
export const PURCHASE_TEXT_MAX = 160;

/** Largo máximo del comienzo del titular de la portada: dos líneas en un teléfono. */
export const HOME_HEADING_MAX = 60;

/** Largo máximo de la frase subrayada: tiene que caber en una línea, sobre su trazo. */
export const HOME_HIGHLIGHT_MAX = 24;

/** Largo máximo de la presentación: tres o cuatro líneas en un teléfono. */
export const HOME_LEAD_MAX = 240;

/** Largo máximo del título para Google, que corta hacia los 60 caracteres. */
export const HOME_SEO_TITLE_MAX = 70;

/** Valores por defecto de Núa. */
/** @type {Readonly<StoreSettings>} */
export const DEFAULT_SETTINGS = Object.freeze({
  whatsapp: "51916669004",
  yape: Object.freeze({ number: "916669004", holder: "Joel Pasapera", qr: null }),
  // Apagado hasta que la cuenta de Mercado Pago y la clave en Cloudflare estén listas.
  pagos: Object.freeze({ mercadoPago: false }),
  // Vacíos hasta que la tienda los escriba en el panel: solo ella sabe dónde entrega y cómo cobra.
  purchase: Object.freeze({ area: "", shipping: "", pickup: "", hours: "", payment: "" }),
  // Apagado hasta que el dueño lo active: a partir de ese momento el panel cuadra el stock con los pedidos.
  stock: Object.freeze({ auto: false, since: null }),
  // Se completan desde el panel («Datos de la tienda»).
  legal: Object.freeze({ businessName: "", ruc: "", address: "", email: "" }),
  quote: Object.freeze({ validityDays: 7, terms: "" }),
  // Vacíos hasta que haya dominio propio o se dé de alta la tienda en Google Search Console.
  site: Object.freeze({ url: "", googleVerification: "" }),
  // El texto de fábrica de la portada (el mismo que trae index.html). Se cambia en «Datos de la tienda».
  home: Object.freeze({
    heading: "Tu aseo de cada día,",
    highlight: "hecho con cuidado",
    lead: "Jabones artesanales, shampoo sin sulfatos, desodorantes, cremas, afeitado y toallas de algodón. Arma tu lista y envíanosla por WhatsApp.",
    seoTitle: "",
  }),
  limits: Object.freeze({ maxPerLine: DEFAULT_MAX_PER_LINE }),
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
 * Deja la dirección principal de la tienda en su forma canónica: solo el
 * sitio, con https y sin barra final.
 *   "nua.pe", "http://nua.pe/", " https://nua.pe/tienda " → "https://nua.pe"
 * @param {string} value  Lo que se escribió.
 * @returns {string}  "" si está vacío o no es la dirección de un sitio.
 */
export function normalizeSiteUrl(value) {
  const typed = value.trim();
  if (typed === "") {
    return "";
  }
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`;
  /** @type {URL} */
  let url;
  try {
    url = new URL(withScheme);
  } catch {
    return "";
  }
  const isWeb = url.protocol === "https:" || url.protocol === "http:";
  // Un sitio público tiene dominio con punto y no lleva usuario ni clave en la dirección.
  if (!isWeb || !url.hostname.includes(".") || url.username !== "" || url.password !== "") {
    return "";
  }
  // Siempre https: así sirve Cloudflare la tienda.
  return `https://${url.host}`;
}

/**
 * Código de verificación de Google Search Console. Admite el código suelto o
 * la etiqueta entera que da Google, que es lo que se suele copiar:
 *   <meta name="google-site-verification" content="AbC123…" />
 * @param {string} value
 * @returns {string}  "" si está vacío o no tiene forma de código.
 */
export function normalizeGoogleVerification(value) {
  const fromTag = /content\s*=\s*["']([^"']*)["']/i.exec(value);
  const code = (fromTag === null ? value : fromTag[1]).trim();
  return /^[A-Za-z0-9_-]{10,120}$/.test(code) ? code : "";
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
  if (!Number.isInteger(settings.quote.validityDays) || settings.quote.validityDays < 1 || settings.quote.validityDays > 60) {
    issues.push("La validez de la cotización debe ser de 1 a 60 días.");
  }
  if (settings.legal.ruc !== "" && !/^(10|15|17|20)\d{9}$/.test(settings.legal.ruc)) {
    issues.push("El RUC debe tener 11 dígitos (empieza por 10 si eres persona natural, 20 si es empresa).");
  }
  if (settings.legal.email !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(settings.legal.email)) {
    issues.push("Revisa el correo para los reclamos.");
  }
  const maxPerLine = settings.limits.maxPerLine;
  if (!Number.isInteger(maxPerLine) || maxPerLine < 1 || maxPerLine > MAX_PER_LINE_CAP) {
    issues.push(`El máximo de unidades por producto debe ser un número entero entre 1 y ${MAX_PER_LINE_CAP}.`);
  }
  if (settings.home.heading.trim() === "") {
    issues.push("Escribe el titular de la portada: es lo primero que lee quien entra a la tienda.");
  }
  if (settings.home.lead.trim() === "") {
    issues.push("Escribe la presentación de la portada: qué vendes y cómo se pide.");
  }
  return issues;
}

/**
 * Datos legales que faltan para que la hoja de reclamación quede completa.
 * @param {LegalSettings} legal
 * @returns {string[]}  Nombres de los campos vacíos.
 */
export function missingLegalData(legal) {
  /** @type {string[]} */
  const missing = [];
  if (legal.businessName === "") {
    missing.push("razón social");
  }
  if (legal.ruc === "") {
    missing.push("RUC");
  }
  if (legal.address === "") {
    missing.push("dirección");
  }
  if (legal.email === "") {
    missing.push("correo para reclamos");
  }
  return missing;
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
  const legal = typeof record.legal === "object" && record.legal !== null ? /** @type {Record<string, unknown>} */ (record.legal) : {};
  const quote = typeof record.quote === "object" && record.quote !== null ? /** @type {Record<string, unknown>} */ (record.quote) : {};
  const purchase = typeof record.purchase === "object" && record.purchase !== null ? /** @type {Record<string, unknown>} */ (record.purchase) : {};
  const stock = typeof record.stock === "object" && record.stock !== null ? /** @type {Record<string, unknown>} */ (record.stock) : {};
  const site = typeof record.site === "object" && record.site !== null ? /** @type {Record<string, unknown>} */ (record.site) : {};
  // Sin el grupo «home» (un tienda.json anterior a esta opción), la portada conserva su texto de fábrica.
  const home = typeof record.home === "object" && record.home !== null ? /** @type {Record<string, unknown>} */ (record.home) : null;
  // Sin una fecha de inicio válida no se sabe desde qué pedido contar: se trata como apagado.
  const stockSince = typeof stock.since === "string" && !Number.isNaN(Date.parse(stock.since)) ? stock.since : null;
  const stockAuto = stock.auto === true && stockSince !== null;
  const validityDays = Number.isInteger(quote.validityDays) ? /** @type {number} */ (quote.validityDays) : DEFAULT_SETTINGS.quote.validityDays;
  /** @param {unknown} value */
  const text = (value) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "");
  /** @param {unknown} value */
  const purchaseText = (value) => text(value).slice(0, PURCHASE_TEXT_MAX);

  const whatsapp = typeof record.whatsapp === "string" ? normalizeWhatsApp(record.whatsapp) : DEFAULT_SETTINGS.whatsapp;
  const number = typeof yape.number === "string" ? normalizeYapeNumber(yape.number) : DEFAULT_SETTINGS.yape.number;
  const holder = typeof yape.holder === "string" && yape.holder.trim() !== "" ? yape.holder.trim() : DEFAULT_SETTINGS.yape.holder;
  const qr = typeof yape.qr === "string" && yape.qr.trim() !== "" ? yape.qr.trim() : null;

  return {
    whatsapp,
    yape: { number, holder, qr },
    pagos: { mercadoPago: pagos.mercadoPago === true },
    purchase: {
      area: purchaseText(purchase.area),
      shipping: purchaseText(purchase.shipping),
      pickup: purchaseText(purchase.pickup),
      hours: purchaseText(purchase.hours),
      payment: purchaseText(purchase.payment),
    },
    stock: { auto: stockAuto, since: stockAuto ? stockSince : null },
    legal: {
      businessName: text(legal.businessName),
      ruc: onlyDigits(text(legal.ruc)),
      address: text(legal.address),
      email: text(legal.email).toLowerCase(),
    },
    quote: {
      validityDays: Math.min(Math.max(validityDays, 1), 60),
      terms: typeof quote.terms === "string" ? quote.terms.replace(/\r\n?/g, "\n").trim().slice(0, 600) : "",
    },
    site: {
      url: typeof site.url === "string" ? normalizeSiteUrl(site.url) : "",
      googleVerification: typeof site.googleVerification === "string" ? normalizeGoogleVerification(site.googleVerification) : "",
    },
    home: home === null ? { ...DEFAULT_SETTINGS.home } : parseHome(home),
    limits: { maxPerLine: parseMaxPerLine(record.limits) },
  };
}

/**
 * Lee el máximo de unidades por línea. Un valor que no sea un entero dentro
 * del rango (o un tienda.json anterior a esta opción) deja el de fábrica.
 * @param {unknown} limits  El grupo «limits» de data/tienda.json.
 * @returns {number}
 */
export function parseMaxPerLine(limits) {
  if (typeof limits !== "object" || limits === null) {
    return DEFAULT_MAX_PER_LINE;
  }
  const value = /** @type {Record<string, unknown>} */ (limits).maxPerLine;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > MAX_PER_LINE_CAP) {
    return DEFAULT_MAX_PER_LINE;
  }
  return value;
}

/**
 * Lee el texto de la portada. El titular y la presentación no pueden quedar
 * vacíos (la portada necesita un encabezado, y Google una descripción): si
 * faltan, valen los de fábrica. La frase subrayada sí puede quitarse.
 * @param {Record<string, unknown>} home
 * @returns {HomeSettings}
 */
function parseHome(home) {
  /** @param {unknown} value */
  const oneLine = (value) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "");
  const heading = oneLine(home.heading).slice(0, HOME_HEADING_MAX).trim();
  const lead = oneLine(home.lead).slice(0, HOME_LEAD_MAX).trim();
  return {
    heading: heading === "" ? DEFAULT_SETTINGS.home.heading : heading,
    highlight: typeof home.highlight === "string" ? oneLine(home.highlight).slice(0, HOME_HIGHLIGHT_MAX).trim() : DEFAULT_SETTINGS.home.highlight,
    lead: lead === "" ? DEFAULT_SETTINGS.home.lead : lead,
    seoTitle: oneLine(home.seoTitle).slice(0, HOME_SEO_TITLE_MAX).trim(),
  };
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
 * @param {Promise<Response>} [underway]  La respuesta, si ya se pidió por adelantado (js/boot/early-data.js).
 * @returns {Promise<StoreSettings>}
 */
export async function loadStoreSettings(url, underway) {
  try {
    const response = await (underway ?? fetch(url, { headers: { Accept: "application/json" } }));
    if (!response.ok) {
      return structuredClone(DEFAULT_SETTINGS);
    }
    return parseSettings(await response.json());
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}
