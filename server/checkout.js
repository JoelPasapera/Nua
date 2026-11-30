// @ts-check

/**
 * @file Cálculo del cobro en el servidor.
 * Responsabilidad única: convertir la lista que envía el navegador en los
 * ítems que se cobran, con los precios y el stock del catálogo publicado, y
 * armar la «preferencia» de Mercado Pago. Funciones puras: se prueban en Node.
 *
 * Regla de seguridad: el navegador solo dice QUÉ quiere y CUÁNTO; el precio
 * siempre sale de data/catalogo.json. Así nadie puede pagar S/ 1 editando la
 * página.
 */

import { effectivePrice, isValidDate } from "../js/domain/sale-window.js";

/** Igual que en la tienda (js/data/commerce-rules.js). */
export const MAX_QTY_PER_LINE = 20;

/** Límite de líneas por pedido: evita peticiones abusivas. */
export const MAX_LINES = 60;

/** Variante implícita de los productos sin opciones (como en js/data/catalog-loader.js). */
const SINGLE_VARIANT_ID = "unica";

/** Error con un mensaje que se puede mostrar al cliente tal cual. */
export class OrderError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = "OrderError";
  }
}

/**
 * @typedef {Object} RequestedLine
 * @property {string} productId
 * @property {string} variantId
 * @property {number} qty
 */

/**
 * @typedef {Object} ChargeItem
 * @property {string} id          "p001:lavanda"
 * @property {string} title       "Jabón artesanal en barra 100 g (Aroma: Lavanda)"
 * @property {number} quantity
 * @property {number} unitCents   Precio unitario en céntimos.
 */

/**
 * @typedef {Object} PricedOrder
 * @property {ChargeItem[]} items
 * @property {number} totalCents
 */

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Lee y valida la lista enviada por el navegador.
 * @param {unknown} body
 * @returns {RequestedLine[]}
 * @throws {OrderError}
 */
export function readRequestedLines(body) {
  if (!isRecord(body) || !Array.isArray(body.lines) || body.lines.length === 0) {
    throw new OrderError("Tu lista está vacía.");
  }
  if (body.lines.length > MAX_LINES) {
    throw new OrderError("La lista es demasiado larga para un solo pago.");
  }
  return body.lines.map((raw) => {
    if (!isRecord(raw) || typeof raw.productId !== "string" || typeof raw.variantId !== "string" || !Number.isInteger(raw.qty)) {
      throw new OrderError("La lista tiene un producto con datos incompletos.");
    }
    return { productId: raw.productId, variantId: raw.variantId, qty: /** @type {number} */ (raw.qty) };
  });
}

/**
 * Pone precio a cada línea con el catálogo publicado y comprueba cantidades y stock.
 * Las líneas repetidas (mismo producto y variante) se suman.
 * @param {unknown} catalog  Contenido de data/catalogo.json.
 * @param {readonly RequestedLine[]} lines
 * @param {Date} [now]  Para saber si cada oferta sigue vigente.
 * @returns {PricedOrder}
 * @throws {OrderError}
 */
export function priceOrder(catalog, lines, now = new Date()) {
  if (!isRecord(catalog) || !Array.isArray(catalog.products)) {
    throw new Error("El catálogo publicado no tiene productos.");
  }

  /** @type {Map<string, Record<string, unknown>>} */
  const products = new Map();
  for (const raw of catalog.products) {
    if (isRecord(raw) && typeof raw.id === "string") {
      products.set(raw.id, raw);
    }
  }

  /** @type {Map<string, ChargeItem>} */
  const merged = new Map();
  /** Unidades pedidas por producto (el stock es del producto, no de cada variante). */
  /** @type {Map<string, number>} */
  const unitsByProduct = new Map();

  for (const line of lines) {
    const product = products.get(line.productId);
    if (product === undefined || typeof product.name !== "string" || !Number.isInteger(product.price)) {
      throw new OrderError("Un producto de tu lista ya no está en el catálogo. Actualiza la página.");
    }
    const name = product.name;
    // Mismo precio que muestra la tienda: si la oferta venció, se cobra el normal.
    const price = effectivePrice({
      price: /** @type {number} */ (product.price),
      compareAt: typeof product.compareAt === "number" ? product.compareAt : undefined,
      saleEndsAt: isValidDate(product.saleEndsAt) ? product.saleEndsAt : undefined,
    }, now).price;
    const stock = Number.isInteger(product.stock) ? /** @type {number} */ (product.stock) : 0;

    const variants = Array.isArray(product.variants) ? product.variants.filter(isRecord) : [];
    const variant = variants.find((item) => item.id === line.variantId);
    const isSingle = variants.length === 0 && line.variantId === SINGLE_VARIANT_ID;
    if (variant === undefined && !isSingle) {
      throw new OrderError(`La opción elegida de «${name}» ya no existe. Vuelve a elegirla.`);
    }
    if (line.qty < 1 || line.qty > MAX_QTY_PER_LINE) {
      throw new OrderError(`La cantidad de «${name}» debe estar entre 1 y ${MAX_QTY_PER_LINE}.`);
    }

    const units = (unitsByProduct.get(line.productId) ?? 0) + line.qty;
    unitsByProduct.set(line.productId, units);
    if (units > stock) {
      throw new OrderError(stock === 0 ? `«${name}» está agotado.` : `De «${name}» solo quedan ${stock} unidades.`);
    }

    const showVariant = variants.length > 1 && variant !== undefined && typeof variant.label === "string";
    const variantName = typeof product.variantName === "string" ? product.variantName : "Opción";
    const key = `${line.productId}:${line.variantId}`;
    const existing = merged.get(key);
    if (existing !== undefined) {
      existing.quantity += line.qty;
      if (existing.quantity > MAX_QTY_PER_LINE) {
        throw new OrderError(`La cantidad de «${name}» debe estar entre 1 y ${MAX_QTY_PER_LINE}.`);
      }
    } else {
      merged.set(key, {
        id: key,
        title: showVariant ? `${name} (${variantName}: ${String(variant?.label)})` : name,
        quantity: line.qty,
        unitCents: price,
      });
    }
  }

  const items = [...merged.values()];
  const totalCents = items.reduce((sum, item) => sum + item.unitCents * item.quantity, 0);
  return { items, totalCents };
}

/** El código de pedido lo comparten la tienda y el servidor (js/domain/order-reference.js). */
export { newOrderReference } from "../js/domain/order-reference.js";

/**
 * Cuerpo para POST https://api.mercadopago.com/checkout/preferences.
 * Al terminar, Mercado Pago devuelve al cliente a la tienda con el resultado
 * en la dirección (?pago=…&payment_id=…), que la tienda verifica con el servidor.
 * @param {PricedOrder} order
 * @param {string} origin     "https://nua-oficial.pages.dev"
 * @param {string} reference  "NUA-7K2Q9M"
 * @returns {Record<string, unknown>}
 */
export function buildPreference(order, origin, reference) {
  /** @type {Record<string, unknown>} */
  const preference = {
    items: order.items.map((item) => ({
      id: item.id,
      title: item.title,
      quantity: item.quantity,
      // Mercado Pago recibe soles con decimales; se redondea a céntimos exactos.
      unit_price: Math.round(item.unitCents) / 100,
      currency_id: "PEN",
    })),
    back_urls: {
      success: `${origin}/?pago=aprobado`,
      pending: `${origin}/?pago=pendiente`,
      failure: `${origin}/?pago=rechazado`,
    },
    auto_return: "approved",
    external_reference: reference,
    statement_descriptor: "NUA",
  };
  // Aviso de pago al servidor (webhook). Mercado Pago solo lo acepta con https,
  // así que en pruebas locales (http) no se envía y el pago se concilia al volver.
  if (origin.startsWith("https://")) {
    preference.notification_url = `${origin}/api/pago/webhook`;
  }
  return preference;
}
