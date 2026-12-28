// @ts-check

/**
 * @file Reglas configurables del catálogo.
 * Responsabilidad única: concentrar los números de negocio en un solo lugar,
 * para cambiarlos sin tocar la lógica.
 */

/**
 * Máximo de unidades de una misma línea, aunque haya más stock, mientras la
 * tienda no fije otro en sus datos (data/tienda.json → limits.maxPerLine).
 */
export const DEFAULT_MAX_PER_LINE = 20;

/** El máximo por línea más alto que la tienda puede fijar. */
export const MAX_PER_LINE_CAP = 9999;

/**
 * Líneas (producto y variante) que puede traer un pedido. El servidor no
 * acepta más (server/checkout.js), así que tampoco las lleva un enlace de
 * lista (js/domain/list-link.js).
 */
export const MAX_ORDER_LINES = 60;

/** Identificador de la variante implícita de los productos sin opciones. */
export const SINGLE_VARIANT_ID = "unica";

/** Productos por página del catálogo. */
export const PAGE_SIZE = 12;

/** Cuántos productos vistos recientemente se recuerdan. */
export const RECENT_LIMIT = 8;

/** Por debajo de estas unidades se avisa de "últimas unidades". */
export const LOW_STOCK_THRESHOLD = 5;
