// @ts-check

/**
 * @file Valoración con estrellas.
 * Responsabilidad única: representar una valoración 0–5 de forma visual y accesible.
 * Las estrellas se rellenan con un recorte proporcional (4,6 → 92 % de ancho).
 */

import { el } from "../../lib/dom.js";
import { formatRating } from "../../lib/format.js";

/**
 * @param {number} rating
 * @param {number} [reviews]
 * @returns {HTMLElement}
 */
export function createRating(rating, reviews) {
  const percent = Math.max(0, Math.min(100, (rating / 5) * 100));
  const label = reviews === undefined
    ? `Valoración ${formatRating(rating)} de 5`
    : `Valoración ${formatRating(rating)} de 5, ${reviews} reseñas`;

  const stars = el("span", { className: "rating__stars", attrs: { "aria-hidden": "true" } }, [
    el("span", { className: "rating__fill", attrs: { style: `inline-size: ${percent.toFixed(1)}%` } }),
  ]);

  return el("p", { className: "rating", attrs: { "aria-label": label, role: "img" } }, [
    stars,
    el("span", { className: "rating__value mono", text: formatRating(rating), attrs: { "aria-hidden": "true" } }),
    reviews === undefined
      ? null
      : el("span", { className: "rating__count", text: `(${reviews})`, attrs: { "aria-hidden": "true" } }),
  ]);
}
