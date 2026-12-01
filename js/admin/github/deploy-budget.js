// @ts-check

/**
 * @file Publicaciones del mes frente al tope del alojamiento.
 * Responsabilidad única: saber cuántas veces se ha publicado este mes y qué
 * tan cerca queda eso del tope del plan gratuito de Cloudflare Pages, que
 * vuelve a construir la tienda con cada publicación.
 *
 * La cuenta sale del historial del repositorio: cada publicación del panel es
 * un commit en la rama principal. Es una aproximación por lo alto de lo que
 * cuenta Cloudflare para esta tienda (un envío con varios commits gasta una
 * sola construcción); la cifra exacta, y la de otros sitios de la misma
 * cuenta, está en el panel de Cloudflare. Funciones puras: se prueban en Node.
 */

/** Construcciones al mes del plan gratuito de Cloudflare Pages (developers.cloudflare.com/pages/platform/limits). */
export const MONTHLY_BUILDS = 500;

/** A partir de esta parte del tope se avisa de que conviene juntar cambios. */
const NEAR_SHARE = 0.8;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Cómo va el mes: con margen, cerca del tope o en el tope.
 * @typedef {"ok" | "near" | "over"} BudgetLevel
 */

/**
 * Primer instante del mes en curso (UTC).
 * @param {Date} now
 * @returns {Date}
 */
export function monthStart(now) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/**
 * Días que faltan para que empiece el mes siguiente (UTC), contando hoy.
 * @param {Date} now
 * @returns {number}  1 o más.
 */
export function daysToNextMonth(now) {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
  return Math.max(1, Math.ceil((next - now.getTime()) / DAY_MS));
}

/**
 * Número de resultados de una lista paginada de GitHub pedida de uno en uno.
 *
 * Con una página por resultado, el número de la última página es el total; lo
 * trae la cabecera Link (`<…&page=37>; rel="last"`). Sin esa cabecera solo hay
 * una página, y el total es lo que vino en ella (0 o 1).
 * @param {string | null} link     Cabecera Link de la respuesta.
 * @param {number} itemsOnPage     Resultados que trajo la página pedida.
 * @returns {number}
 */
export function totalFromLink(link, itemsOnPage) {
  if (link === null) {
    return itemsOnPage;
  }
  for (const part of link.split(",")) {
    if (!/rel="last"/.test(part)) {
      continue;
    }
    const page = /[?&]page=(\d+)/.exec(part);
    if (page !== null) {
      return Number(page[1]);
    }
  }
  return itemsOnPage;
}

/**
 * @param {number} count  Publicaciones de este mes.
 * @returns {BudgetLevel}
 */
export function budgetLevel(count) {
  if (count >= MONTHLY_BUILDS) {
    return "over";
  }
  return count >= MONTHLY_BUILDS * NEAR_SHARE ? "near" : "ok";
}

/**
 * Texto del contador que se ve junto al botón de publicar.
 * @param {number} count
 * @param {Date} now
 * @returns {string}
 */
export function budgetText(count, now) {
  const base = `Publicaciones este mes: ${count} de ${MONTHLY_BUILDS}`;
  const level = budgetLevel(count);
  if (level === "ok") {
    return `${base}.`;
  }
  const days = daysToNextMonth(now);
  const reset = days === 1 ? "mañana vuelve a cero" : `vuelve a cero en ${days} días`;
  if (level === "near") {
    return `${base}. Junta varios cambios en cada publicación: el contador ${reset}.`;
  }
  return `${base}. Cloudflare puede dejar de actualizar la tienda hasta el mes que viene: el contador ${reset}.`;
}
