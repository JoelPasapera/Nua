// @ts-check

/**
 * @file Cálculo del importe de un pedido.
 * Responsabilidad única: aplicar cupones y envío a unas líneas resueltas y
 * devolver el resumen económico. Todo en céntimos enteros.
 */

import { COUPONS, FREE_SHIPPING_THRESHOLD, SHIPPING_RULES } from "../data/commerce-rules.js";
import { formatMoney } from "../lib/format.js";

/** @typedef {import("../types.js").ResolvedCartLine} ResolvedCartLine */
/** @typedef {import("../types.js").CartSummary} CartSummary */
/** @typedef {import("../types.js").CouponStatus} CouponStatus */
/** @typedef {import("../types.js").ShippingZone} ShippingZone */
/** @typedef {import("../data/commerce-rules.js").CouponRule} CouponRule */
/** @typedef {import("../data/commerce-rules.js").ShippingRule} ShippingRule */

/**
 * @param {string} code
 * @returns {CouponRule | undefined}
 */
export function findCoupon(code) {
  const normalized = code.trim().toUpperCase();
  return COUPONS.find((coupon) => coupon.code === normalized);
}

/**
 * @param {ShippingZone} zone
 * @returns {ShippingRule}
 */
export function shippingRuleFor(zone) {
  const rule = SHIPPING_RULES.find((candidate) => candidate.zone === zone);
  return rule ?? SHIPPING_RULES[0];
}

/**
 * Descuento de un cupón sobre un subtotal (nunca mayor que el subtotal).
 * @param {CouponRule} coupon
 * @param {number} subtotal
 * @returns {number}
 */
function couponDiscount(coupon, subtotal) {
  if (coupon.type === "percent") {
    return Math.round((subtotal * coupon.value) / 100);
  }
  if (coupon.type === "fixed") {
    return Math.min(coupon.value, subtotal);
  }
  return 0;
}

/**
 * Comprueba un código de cupón contra un subtotal.
 * @param {string | null} code
 * @param {number} subtotal
 * @returns {{ status: CouponStatus | null, rule: CouponRule | null }}
 */
function evaluateCoupon(code, subtotal) {
  if (code === null || code.trim() === "") {
    return { status: null, rule: null };
  }

  const rule = findCoupon(code);

  if (rule === undefined) {
    return {
      status: { code, valid: false, message: "Este cupón no existe. Revisa que esté bien escrito." },
      rule: null,
    };
  }

  if (subtotal < rule.minSubtotal) {
    const missing = formatMoney(rule.minSubtotal - subtotal);
    return {
      status: { code: rule.code, valid: false, message: `Te faltan ${missing} para usar este cupón.` },
      rule: null,
    };
  }

  return { status: { code: rule.code, valid: true, message: rule.description }, rule };
}

/**
 * Resumen económico completo.
 * @param {readonly ResolvedCartLine[]} lines
 * @param {string | null} couponCode
 * @param {ShippingZone} zone
 * @returns {CartSummary}
 */
export function summarize(lines, couponCode, zone) {
  let subtotal = 0;
  let itemCount = 0;

  for (const line of lines) {
    subtotal += line.lineTotal;
    itemCount += line.qty;
  }

  const { status, rule } = evaluateCoupon(couponCode, subtotal);
  const discount = rule === null ? 0 : couponDiscount(rule, subtotal);
  const discounted = subtotal - discount;

  const freeByThreshold = discounted >= FREE_SHIPPING_THRESHOLD;
  const freeByCoupon = rule !== null && rule.type === "free-shipping";
  const isEmpty = itemCount === 0;

  let shipping = shippingRuleFor(zone).cost;
  if (isEmpty || freeByThreshold || freeByCoupon) {
    shipping = 0;
  }

  return {
    itemCount,
    subtotal,
    discount,
    shipping,
    total: discounted + shipping,
    freeShippingRemaining: freeByThreshold || freeByCoupon ? 0 : FREE_SHIPPING_THRESHOLD - discounted,
    coupon: status,
  };
}
