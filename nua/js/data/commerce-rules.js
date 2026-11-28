// @ts-check

/**
 * @file Reglas comerciales configurables: cupones, envíos y límites.
 * Responsabilidad única: concentrar los números de negocio en un solo lugar,
 * para cambiarlos sin tocar la lógica (js/domain/pricing.js).
 * Todos los importes están en céntimos.
 */

/**
 * @typedef {Object} CouponRule
 * @property {string} code
 * @property {"percent" | "fixed" | "free-shipping"} type
 * @property {number} value           Porcentaje (0–100) o céntimos, según `type`.
 * @property {number} minSubtotal     Subtotal mínimo para aplicarlo.
 * @property {string} description
 */

/** @type {ReadonlyArray<CouponRule>} */
export const COUPONS = Object.freeze([
  { code: "NUA10", type: "percent", value: 10, minSubtotal: 0, description: "10 % de descuento en todo el pedido" },
  { code: "ENVIOGRATIS", type: "free-shipping", value: 0, minSubtotal: 5000, description: "Envío gratis desde S/ 50" },
  { code: "BIENVENIDA15", type: "fixed", value: 1500, minSubtotal: 10000, description: "S/ 15 menos en compras desde S/ 100" },
]);

/**
 * @typedef {Object} ShippingRule
 * @property {import("../types.js").ShippingZone} zone
 * @property {string} label
 * @property {number} cost
 * @property {string} eta              Plazo de entrega legible.
 * @property {boolean} cashOnDelivery  Si admite pago contra entrega.
 */

/** @type {ReadonlyArray<ShippingRule>} */
export const SHIPPING_RULES = Object.freeze([
  { zone: "lima", label: "Lima Metropolitana", cost: 1000, eta: "1 a 2 días hábiles", cashOnDelivery: true },
  { zone: "callao", label: "Callao", cost: 1000, eta: "1 a 2 días hábiles", cashOnDelivery: true },
  { zone: "provincias", label: "Provincias", cost: 1800, eta: "3 a 6 días hábiles", cashOnDelivery: false },
]);

/** Subtotal (ya descontado) desde el que el envío es gratis. */
export const FREE_SHIPPING_THRESHOLD = 15000;

/** Máximo de unidades de una misma línea, aunque haya más stock. */
export const MAX_QTY_PER_LINE = 20;

/** Productos por página del catálogo. */
export const PAGE_SIZE = 12;

/** Cuántos productos vistos recientemente se recuerdan. */
export const RECENT_LIMIT = 8;

/** Por debajo de estas unidades se avisa de "últimas unidades". */
export const LOW_STOCK_THRESHOLD = 5;
