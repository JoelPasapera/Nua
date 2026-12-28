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
 *
 * El precio de cada unidad se calcula con la misma regla que usa la tienda
 * (js/domain/line-price.js): precio propio de la variante, precio del producto
 * o precio por mayor según las unidades pedidas.
 */

// MAX_ORDER_LINES: límite de líneas por pedido, que evita peticiones abusivas.
// SINGLE_VARIANT_ID: variante implícita de los productos sin opciones.
import { DEFAULT_MAX_PER_LINE, MAX_ORDER_LINES, SINGLE_VARIANT_ID } from "../js/data/commerce-rules.js";
import { readOwnPrice, readWholesale, unitPrice } from "../js/domain/line-price.js";
import { effectivePrice, isValidDate } from "../js/domain/sale-window.js";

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
 * @property {string[]} issues  Solo en modo tolerante: lo que no cuadra con el catálogo, en palabras del dueño.
 */

/**
 * @typedef {Object} PriceOptions
 * @property {boolean} [lenient]
 *   false (cobro en línea): cualquier diferencia con el catálogo detiene el pedido con un mensaje para el cliente.
 *   true (registro de un pedido ya enviado por WhatsApp): se anota lo que se pueda y las diferencias van en `issues`.
 * @property {number} [maxPerLine]
 *   Máximo de unidades por línea que fija la tienda (data/tienda.json → limits.maxPerLine), el mismo
 *   que aplica la tienda al armar la lista. Sin él vale el de fábrica.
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
  if (body.lines.length > MAX_ORDER_LINES) {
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
 *
 * Para cobrar, el pedido debe cuadrar exactamente con el catálogo. Para
 * registrar un pedido que el cliente ya envió por WhatsApp (modo tolerante) no
 * tendría sentido rechazarlo: el mensaje ya llegó. Se anota con lo que se
 * reconozca y se avisa al dueño de lo que no cuadra (un producto retirado, más
 * unidades de las que quedan), para que el código del mensaje exista en el panel.
 * @param {unknown} catalog  Contenido de data/catalogo.json.
 * @param {readonly RequestedLine[]} lines
 * @param {Date} [now]  Para saber si cada oferta sigue vigente.
 * @param {PriceOptions} [options]
 * @returns {PricedOrder}
 * @throws {OrderError}
 */
export function priceOrder(catalog, lines, now = new Date(), options = {}) {
  if (!isRecord(catalog) || !Array.isArray(catalog.products)) {
    throw new Error("El catálogo publicado no tiene productos.");
  }
  const lenient = options.lenient === true;
  const maxPerLine = options.maxPerLine ?? DEFAULT_MAX_PER_LINE;
  /** @type {string[]} */
  const issues = [];

  /**
   * Una diferencia con el catálogo: detiene el cobro, o se anota para el dueño.
   * @param {string} forCustomer
   * @param {string} forOwner
   * @returns {void}
   */
  function mismatch(forCustomer, forOwner) {
    if (!lenient) {
      throw new OrderError(forCustomer);
    }
    issues.push(forOwner);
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
  /**
   * Con qué se calcula el precio de cada línea. Se resuelve al final, porque el
   * precio por mayor depende de las unidades de todo el producto.
   * @type {Map<string, { productId: string, basePrice: number, ownPrice: number | undefined, tiers: import("../js/types.js").PriceTier[] }>}
   */
  const pricing = new Map();
  /** Unidades pedidas por producto (el stock es del producto, no de cada variante). */
  /** @type {Map<string, number>} */
  const unitsByProduct = new Map();
  /** Unidades por producto de variantes sin precio propio: las que cuentan para el precio por mayor. */
  /** @type {Map<string, number>} */
  const unitsAtBaseByProduct = new Map();
  /** Productos sin stock suficiente ya anotados (uno por producto, no por línea). */
  /** @type {Set<string>} */
  const shortOfStock = new Set();

  for (const line of lines) {
    const product = products.get(line.productId);
    if (product === undefined || typeof product.name !== "string" || !Number.isInteger(product.price)) {
      mismatch(
        "Un producto de tu lista ya no está en el catálogo. Actualiza la página.",
        "Un producto de la lista ya no está en el catálogo y no se pudo anotar: míralo en el mensaje de WhatsApp.",
      );
      continue;
    }
    const name = product.name;
    // Un producto oculto no está a la venta: la tienda ni lo muestra, así que solo llega aquí
    // desde una lista armada antes de ocultarlo (o desde una petición hecha a mano).
    if (product.hidden === true) {
      mismatch(
        `«${name}» ya no está disponible. Quítalo de tu lista.`,
        `«${name}» figura oculto en el catálogo: el cliente lo tenía en su lista de antes.`,
      );
      continue;
    }
    // Mismo precio que muestra la tienda: si la oferta venció, se cobra el normal.
    const effective = effectivePrice({
      price: /** @type {number} */ (product.price),
      compareAt: typeof product.compareAt === "number" ? product.compareAt : undefined,
      saleEndsAt: isValidDate(product.saleEndsAt) ? product.saleEndsAt : undefined,
    }, now);
    const price = effective.price;
    const stock = Number.isInteger(product.stock) ? /** @type {number} */ (product.stock) : 0;

    const variants = Array.isArray(product.variants) ? product.variants.filter(isRecord) : [];
    const variant = variants.find((item) => item.id === line.variantId);
    const isSingle = variants.length === 0 && line.variantId === SINGLE_VARIANT_ID;
    if (variant === undefined && !isSingle) {
      mismatch(
        `La opción elegida de «${name}» ya no existe. Vuelve a elegirla.`,
        `«${name}»: la opción que eligió el cliente ya no existe.`,
      );
    }
    // Una variante marcada como agotada no se vende aunque al producto le quede stock.
    if (variant !== undefined && variant.soldOut === true) {
      const label = typeof variant.label === "string" ? variant.label : line.variantId;
      mismatch(
        `«${name}» (${label}) está agotado.`,
        `«${name}»: «${label}» figura agotado.`,
      );
    }
    // Una cantidad fuera de rango no es un catálogo desactualizado, es una petición inválida: se rechaza siempre.
    if (line.qty < 1 || line.qty > maxPerLine) {
      throw new OrderError(`La cantidad de «${name}» debe estar entre 1 y ${maxPerLine}.`);
    }

    const units = (unitsByProduct.get(line.productId) ?? 0) + line.qty;
    unitsByProduct.set(line.productId, units);
    if (units > stock && !shortOfStock.has(line.productId)) {
      shortOfStock.add(line.productId);
      mismatch(
        stock === 0 ? `«${name}» está agotado.` : `De «${name}» solo quedan ${stock} unidades.`,
        stock === 0 ? `«${name}» figura agotado.` : `De «${name}» se pidieron más unidades de las que quedan (${stock}).`,
      );
    }

    const showVariant = variants.length > 1 && variant !== undefined && typeof variant.label === "string";
    const variantName = typeof product.variantName === "string" ? product.variantName : "Opción";
    const key = `${line.productId}:${line.variantId}`;
    const existing = merged.get(key);
    if (existing !== undefined) {
      existing.quantity += line.qty;
      if (existing.quantity > maxPerLine) {
        throw new OrderError(`La cantidad de «${name}» debe estar entre 1 y ${maxPerLine}.`);
      }
    } else {
      merged.set(key, {
        id: key,
        title: showVariant ? `${name} (${variantName}: ${String(variant?.label)})` : name,
        quantity: line.qty,
        // Provisional: el precio definitivo se pone al terminar de recorrer la lista.
        unitCents: price,
      });
      pricing.set(key, {
        productId: line.productId,
        basePrice: price,
        ownPrice: variant === undefined ? undefined : readOwnPrice(variant.price),
        tiers: readWholesale(product.wholesale, effective.compareAt ?? price),
      });
    }

    const hasOwnPrice = variant !== undefined && readOwnPrice(variant.price) !== undefined;
    if (!hasOwnPrice) {
      unitsAtBaseByProduct.set(line.productId, (unitsAtBaseByProduct.get(line.productId) ?? 0) + line.qty);
    }
  }

  // Precio de cada unidad, ya con todas las líneas a la vista.
  for (const [key, item] of merged) {
    const source = pricing.get(key);
    if (source !== undefined) {
      const unitsAtBase = unitsAtBaseByProduct.get(source.productId) ?? 0;
      item.unitCents = unitPrice(source.basePrice, source.ownPrice, source.tiers, unitsAtBase);
    }
  }

  const items = [...merged.values()];
  const totalCents = items.reduce((sum, item) => sum + item.unitCents * item.quantity, 0);
  return { items, totalCents, issues };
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
