// @ts-check

/**
 * @file Reglas configurables del catálogo.
 * Responsabilidad única: concentrar los números de negocio en un solo lugar,
 * para cambiarlos sin tocar la lógica.
 */

/** Máximo de unidades de una misma línea, aunque haya más stock. */
export const MAX_QTY_PER_LINE = 20;

/** Productos por página del catálogo. */
export const PAGE_SIZE = 12;

/** Cuántos productos vistos recientemente se recuerdan. */
export const RECENT_LIMIT = 8;

/** Por debajo de estas unidades se avisa de "últimas unidades". */
export const LOW_STOCK_THRESHOLD = 5;
