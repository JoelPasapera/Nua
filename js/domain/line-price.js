// @ts-check

/**
 * @file Cuánto cuesta una unidad.
 * Responsabilidad única: la regla de precio de una línea de la lista. La usan el
 * navegador (ficha, «Mi lista», cotización, mensaje de WhatsApp) y el servidor
 * (cobro en línea y registro de pedidos), para que nunca den cifras distintas.
 *
 * La regla, en orden:
 *
 *   1. Una variante con precio propio cuesta ese precio, siempre: es otra
 *      presentación (180 ml frente a 375 ml), y ni las ofertas ni el precio por
 *      mayor del producto la tocan.
 *   2. Las demás variantes cuestan el precio del producto, que llega aquí ya
 *      «vigente»: con la oferta aplicada si sigue en pie (js/domain/sale-window.js).
 *   3. Si el producto tiene precio por mayor, a esas variantes se les aplica el
 *      escalón más alto que alcancen sus unidades sumadas: 4 de un tipo y 8 de
 *      otro son 12 unidades del producto. El precio por mayor nunca sube el
 *      precio: si una oferta ya lo deja más barato, vale la oferta.
 *
 * Funciones puras y sin tipos del catálogo en las entradas principales: el
 * servidor trabaja con el JSON tal como está publicado, no con productos ya
 * normalizados.
 */

import { discountPercent } from "../lib/format.js";

/** @typedef {import("../types.js").PriceTier} PriceTier */
/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("../types.js").ProductVariant} ProductVariant */

/** Escalones que se leen como mucho de un producto: más no caben en una ficha ni hacen falta. */
export const MAX_PRICE_TIERS = 4;

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Precio propio de una variante leído del JSON: un entero de céntimos mayor
 * que cero, o nada.
 * @param {unknown} value
 * @returns {number | undefined}
 */
export function readOwnPrice(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return undefined;
  }
  const cents = Math.round(value);
  return cents > 0 ? cents : undefined;
}

/**
 * Lee el precio por mayor de un producto del JSON, con tolerancia: lo que no
 * tenga sentido se descarta en lugar de invalidar el producto entero.
 *
 * Queda ordenado de menos a más unidades, y cada escalón es más barato que el
 * anterior: uno que no rebaja nada (o que repite cantidad) no se conserva.
 *
 * @param {unknown} raw  Lista de { minQty, price }.
 * @returns {PriceTier[]}
 */
export function readPriceTiers(raw) {
  if (!Array.isArray(raw)) {
    return [];
  }

  /** @type {PriceTier[]} */
  const candidates = [];
  for (const item of raw) {
    if (!isRecord(item)) {
      continue;
    }
    const minQty = typeof item.minQty === "number" ? Math.round(item.minQty) : Number.NaN;
    const price = readOwnPrice(item.price);
    if (Number.isFinite(minQty) && minQty >= 2 && price !== undefined) {
      candidates.push({ minQty, price });
    }
  }
  candidates.sort((a, b) => a.minQty - b.minQty);

  /** @type {PriceTier[]} */
  const tiers = [];
  for (const tier of candidates) {
    const previous = tiers[tiers.length - 1];
    const repeatsQuantity = previous !== undefined && previous.minQty === tier.minQty;
    const isCheaper = previous === undefined || tier.price < previous.price;
    if (!repeatsQuantity && isCheaper && tiers.length < MAX_PRICE_TIERS) {
      tiers.push(tier);
    }
  }
  return tiers;
}

/**
 * Precio por mayor de un producto tal como vale: solo los escalones que de
 * verdad rebajan su precio normal (el de antes de cualquier oferta). Lo usan el
 * cargador del catálogo y el servidor, para que apliquen exactamente los mismos.
 * @param {unknown} raw            Lista de { minQty, price } del JSON.
 * @param {number} regularPrice    Precio normal del producto, en céntimos.
 * @returns {PriceTier[]}
 */
export function readWholesale(raw, regularPrice) {
  return readPriceTiers(raw).filter((tier) => tier.price < regularPrice);
}

/**
 * Escalón del precio por mayor que alcanzan unas unidades.
 * @param {readonly PriceTier[]} tiers  De menos a más unidades.
 * @param {number} units
 * @returns {PriceTier | null} null si no llegan a ninguno.
 */
export function reachedTier(tiers, units) {
  /** @type {PriceTier | null} */
  let reached = null;
  for (const tier of tiers) {
    if (units >= tier.minQty) {
      reached = tier;
    }
  }
  return reached;
}

/**
 * Precio de una unidad, en céntimos.
 * @param {number} basePrice              Precio vigente del producto.
 * @param {number | undefined} ownPrice   Precio propio de la variante, si lo tiene.
 * @param {readonly PriceTier[]} tiers    Precio por mayor del producto ([] si no tiene).
 * @param {number} unitsAtBasePrice       Unidades del producto en la lista, sumando solo las
 *   variantes sin precio propio (las únicas a las que se aplica el precio por mayor).
 * @returns {number}
 */
export function unitPrice(basePrice, ownPrice, tiers, unitsAtBasePrice) {
  if (ownPrice !== undefined) {
    return ownPrice;
  }
  const tier = reachedTier(tiers, unitsAtBasePrice);
  if (tier === null) {
    return basePrice;
  }
  return Math.min(basePrice, tier.price);
}

/* ---------------------------- Con productos del catálogo ---------------------------- */

/**
 * Precio por mayor de un producto ([] si no tiene).
 * @param {Product} product
 * @returns {readonly PriceTier[]}
 */
export function tiersOf(product) {
  return product.wholesale ?? [];
}

/**
 * Precio normal de un producto: el de antes de su oferta, si la tiene. Con él
 * se compara el precio por mayor, que debe rebajar el precio de siempre aunque
 * hoy haya una oferta todavía más baja.
 * @param {Product} product
 * @returns {number}
 */
export function regularPriceOf(product) {
  if (product.compareAt !== undefined && product.compareAt > product.price) {
    return product.compareAt;
  }
  return product.price;
}

/**
 * Los escalones del precio por mayor que de verdad abaratan lo que hoy cuesta
 * el producto. Son los que se anuncian en la tienda: un escalón que no baja del
 * precio vigente (porque el producto está en oferta por debajo) no se enseña, y
 * si todas las variantes tienen precio propio no hay nada a lo que aplicarlo.
 * @param {Product} product
 * @returns {PriceTier[]} De menos a más unidades.
 */
export function wholesaleSteps(product) {
  const appliesToSomeVariant = advertisedVariants(product).some((variant) => variant.price === undefined);
  if (!appliesToSomeVariant) {
    return [];
  }
  return tiersOf(product).filter((tier) => tier.price < product.price);
}

/**
 * El primer escalón del precio por mayor en una frase corta: «6 o más: S/ 16.00 c/u».
 * Es el que antes se alcanza y el que se anuncia fuera de la ficha (la tarjeta
 * de la tienda, el catálogo en PDF); los demás se ven en la ficha.
 * @param {Product} product
 * @param {(cents: number) => string} format  Cómo se escribe un importe: `formatMoney` en la interfaz,
 *   `soles` en lo que se imprime o se comparte como texto.
 * @returns {string | null} null si no tiene precio por mayor que anunciar.
 */
export function wholesaleTeaser(product, format) {
  const steps = wholesaleSteps(product);
  if (steps.length === 0) {
    return null;
  }
  const first = steps[0];
  return `${first.minQty} o más: ${format(first.price)} c/u`;
}

/**
 * El siguiente escalón que aún no alcanzan unas unidades.
 * @param {readonly PriceTier[]} tiers  De menos a más unidades.
 * @param {number} units
 * @returns {PriceTier | null} null si ya se alcanzó el último (o no hay ninguno).
 */
export function nextTier(tiers, units) {
  for (const tier of tiers) {
    if (units < tier.minQty) {
      return tier;
    }
  }
  return null;
}

/**
 * @typedef {Object} WholesaleOffer
 * @property {number} missing  Unidades que faltan para el siguiente escalón.
 * @property {number} price    Lo que costaría entonces cada unidad, en céntimos.
 */

/**
 * Lo que le falta a un pedido para pagar menos por un producto: el siguiente
 * escalón de su precio por mayor.
 * @param {Product} product
 * @param {Iterable<{ variantId: string, qty: number }>} picks  Lo pedido de ese producto, por variante.
 * @returns {WholesaleOffer | null} null si no hay escalón siguiente, si aún no lleva ninguna
 *   unidad que cuente, o si el producto no tiene unidades suficientes para alcanzarlo.
 */
export function wholesaleOffer(product, picks) {
  const units = unitsAtBasePrice(product, picks);
  if (units === 0) {
    return null;
  }
  const next = nextTier(wholesaleSteps(product), units);
  if (next === null || product.stock < next.minQty) {
    return null;
  }
  return { missing: next.minQty - units, price: next.price };
}

/**
 * Lo primero que está mal en un precio por mayor tal como se escribe en el
 * panel, con palabras para quien lo edita; null si está bien. Cada escalón
 * debe pedir más unidades que el anterior y costar menos.
 * @param {readonly PriceTier[]} tiers  En el orden en que se escribieron.
 * @param {number} regularPrice  Precio normal del producto (el de antes de cualquier oferta), en céntimos.
 * @returns {string | null}
 */
export function wholesaleIssue(tiers, regularPrice) {
  if (tiers.length > MAX_PRICE_TIERS) {
    return `Precio por mayor: como mucho ${MAX_PRICE_TIERS} escalones.`;
  }
  let previousQty = 1;
  let previousPrice = regularPrice;
  for (const tier of tiers) {
    if (!Number.isInteger(tier.minQty) || tier.minQty <= previousQty) {
      return previousQty === 1
        ? "Precio por mayor: la cantidad mínima debe ser 2 o más."
        : "Precio por mayor: cada escalón debe pedir más unidades que el anterior.";
    }
    if (!Number.isInteger(tier.price) || tier.price <= 0 || tier.price >= previousPrice) {
      return previousPrice === regularPrice
        ? "Precio por mayor: debe ser menor que el precio normal del producto."
        : "Precio por mayor: cada escalón debe costar menos que el anterior.";
    }
    previousQty = tier.minQty;
    previousPrice = tier.price;
  }
  return null;
}

/**
 * Precio de una variante cuando se pide una sola unidad (sin precio por mayor).
 * @param {Product} product
 * @param {ProductVariant} variant
 * @returns {number}
 */
export function listPrice(product, variant) {
  return unitPrice(product.price, variant.price, [], 0);
}

/**
 * Precio de una unidad de una variante dentro de un pedido.
 * @param {Product} product
 * @param {ProductVariant} variant
 * @param {number} unitsAtBasePrice  Unidades del producto pedidas a precio del producto
 *   (ver `unitsAtBasePrice`): deciden el escalón del precio por mayor.
 * @returns {number}
 */
export function priceInOrder(product, variant, unitsAtBasePrice) {
  return unitPrice(product.price, variant.price, tiersOf(product), unitsAtBasePrice);
}

/**
 * Unidades de un producto que cuentan para su precio por mayor: las de las
 * variantes sin precio propio.
 * @param {Product} product
 * @param {Iterable<{ variantId: string, qty: number }>} picks  Lo pedido de ese producto, por variante.
 * @returns {number}
 */
export function unitsAtBasePrice(product, picks) {
  /** @type {Set<string>} */
  const withOwnPrice = new Set();
  for (const variant of product.variants) {
    if (variant.price !== undefined) {
      withOwnPrice.add(variant.id);
    }
  }

  let units = 0;
  for (const pick of picks) {
    if (!withOwnPrice.has(pick.variantId)) {
      units += pick.qty;
    }
  }
  return units;
}

/**
 * true si alguna variante del producto tiene precio propio.
 * @param {Product} product
 * @returns {boolean}
 */
export function hasOwnPrices(product) {
  return product.variants.some((variant) => variant.price !== undefined);
}

/**
 * Las variantes que cuentan para anunciar el producto: las que se pueden
 * pedir; si están todas agotadas, todas (el precio sigue siendo informativo).
 * @param {Product} product
 * @returns {readonly ProductVariant[]}
 */
function advertisedVariants(product) {
  const available = product.variants.filter((variant) => variant.soldOut !== true);
  return available.length > 0 ? available : product.variants;
}

/**
 * ¿La oferta del producto rebaja algo de lo que se anuncia? Una variante con
 * precio propio no entra en la oferta: si todas lo tienen, el producto no está
 * en oferta aunque conserve su «precio anterior».
 * @param {Product} product
 * @returns {boolean}
 */
export function isOnSale(product) {
  if (product.compareAt === undefined || product.compareAt <= product.price) {
    return false;
  }
  return advertisedVariants(product).some((variant) => variant.price === undefined);
}

/**
 * Precio anterior de una variante, para tacharlo a su lado: el del producto
 * si está en oferta y la variante no tiene precio propio.
 * @param {Product} product
 * @param {ProductVariant} variant
 * @returns {number | undefined}
 */
export function variantCompareAt(product, variant) {
  if (variant.price !== undefined || product.compareAt === undefined || product.compareAt <= product.price) {
    return undefined;
  }
  return product.compareAt;
}

/**
 * @typedef {Object} ShownPrice
 * @property {number} cents       El precio más bajo al que se puede comprar el producto.
 * @property {boolean} isFrom     true si hay variantes más caras: se muestra como «Desde S/ …».
 * @property {number} [compareAt] Precio anterior, para tacharlo. Solo cuando el precio anunciado es
 *   el rebajado: si el más bajo es el precio propio de una variante, un tachado a su lado mentiría.
 */

/**
 * El precio anunciado, como texto: "S/ 17.00" o, si hay variantes más caras, "Desde S/ 10.00".
 * @param {Product} product
 * @param {(cents: number) => string} format  Cómo se escribe un importe: `formatMoney` en la interfaz,
 *   `soles` en títulos y descripciones.
 * @param {string} [fromWord]  Cómo se escribe «desde»: con mayúscula al empezar una frase, en minúscula en medio de ella.
 * @returns {string}
 */
export function shownPriceText(product, format, fromWord = "Desde") {
  const shown = shownPrice(product);
  const amount = format(shown.cents);
  return shown.isFrom ? `${fromWord} ${amount}` : amount;
}

/**
 * El precio con el que se anuncia un producto en su tarjeta, su ficha, su
 * página y sus enlaces: el más bajo de las variantes que se pueden pedir.
 * @param {Product} product
 * @returns {ShownPrice}
 */
export function shownPrice(product) {
  if (!hasOwnPrices(product)) {
    /** @type {ShownPrice} */
    const single = { cents: product.price, isFrom: false };
    if (product.compareAt !== undefined && product.compareAt > product.price) {
      single.compareAt = product.compareAt;
    }
    return single;
  }

  let lowest = Number.POSITIVE_INFINITY;
  let highest = 0;
  /** El precio anterior de la variante más barata, si es una de las rebajadas. */
  let compareAtOfLowest;
  for (const variant of advertisedVariants(product)) {
    const price = listPrice(product, variant);
    if (price < lowest) {
      lowest = price;
      compareAtOfLowest = variantCompareAt(product, variant);
    } else if (price === lowest && compareAtOfLowest === undefined) {
      // Dos variantes al mismo precio, una de ellas rebajada: la rebaja se anuncia.
      compareAtOfLowest = variantCompareAt(product, variant);
    }
    highest = Math.max(highest, price);
  }

  /** @type {ShownPrice} */
  const shown = { cents: lowest, isFrom: lowest < highest };
  if (compareAtOfLowest !== undefined) {
    shown.compareAt = compareAtOfLowest;
  }
  return shown;
}

/**
 * Porcentaje de rebaja que se anuncia junto al precio (0 si no se anuncia ninguno).
 * @param {Product} product
 * @returns {number}
 */
export function shownDiscount(product) {
  const shown = shownPrice(product);
  if (shown.compareAt === undefined) {
    return 0;
  }
  return discountPercent(shown.cents, shown.compareAt);
}
