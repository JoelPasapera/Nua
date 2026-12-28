// @ts-check

/**
 * @file Precio por mayor en la ficha de un producto.
 * Responsabilidad única: enseñar los escalones («6 o más unidades, S/ 16.00
 * cada una»), marcar el que ya se alcanza con las unidades que se llevan y
 * decir cuántas faltan para el siguiente.
 *
 * No decide precios: los escalones y cuál se alcanza salen del dominio
 * (js/domain/line-price.js), que es lo mismo que usan «Mi lista» y el servidor
 * al cobrar.
 */

import { nextTier, reachedTier, wholesaleSteps } from "../../domain/line-price.js";
import { el } from "../../lib/dom.js";
import { formatMoney, pluralize } from "../../lib/format.js";

/** @typedef {import("../../types.js").Product} Product */
/** @typedef {import("../../types.js").PriceTier} PriceTier */

/**
 * @typedef {Object} WholesaleTable
 * @property {HTMLElement} element
 * @property {(units: number) => void} setUnits
 *   Unidades del producto que se llevarían (las de la lista más las marcadas en la ficha), contando
 *   solo las que entran en el precio por mayor. Marca el escalón alcanzado y actualiza el aviso.
 */

/**
 * Lo que se dice bajo los escalones según las unidades que se llevan.
 * @param {readonly PriceTier[]} steps
 * @param {number} units
 * @returns {string}
 */
export function wholesaleHint(steps, units) {
  const next = nextTier(steps, units);
  if (next === null) {
    const best = steps[steps.length - 1];
    return `Ya llevas el mejor precio: ${formatMoney(best.price)} cada una.`;
  }
  if (units === 0) {
    return "";
  }
  const missing = next.minQty - units;
  return `Con ${pluralize(missing, "unidad", "unidades")} más, cada una te sale a ${formatMoney(next.price)}.`;
}

/**
 * Tabla del precio por mayor de un producto; null si no tiene nada que anunciar.
 * @param {Product} product
 * @returns {WholesaleTable | null}
 */
export function createWholesaleTable(product) {
  const steps = wholesaleSteps(product);
  if (steps.length === 0) {
    return null;
  }

  const rows = steps.map((tier) => el("li", { className: "wholesale__step", dataset: { reached: "false" } }, [
    el("span", { className: "wholesale__units", text: `${tier.minQty} o más unidades` }),
    el("span", { className: "wholesale__price mono", text: `${formatMoney(tier.price)} c/u` }),
  ]));
  const hint = el("p", { className: "wholesale__hint", attrs: { "aria-live": "polite" } });

  // Con variantes, las unidades se suman entre todas; las de precio propio quedan fuera.
  const hasVariants = product.variants.length > 1;
  const someOwnPrice = product.variants.some((variant) => variant.price !== undefined);
  /** @type {string} */
  let scope = "";
  if (hasVariants && someOwnPrice) {
    scope = "Se suman las unidades de todos los tipos, menos los que tienen su propio precio.";
  } else if (hasVariants) {
    scope = "Se suman las unidades de todos los tipos.";
  }

  const element = el("section", { className: "wholesale", attrs: { "aria-label": "Precio por mayor" } }, [
    el("p", { className: "wholesale__title", text: "Precio por mayor" }),
    el("ul", { className: "wholesale__steps" }, rows),
    scope === "" ? null : el("p", { className: "wholesale__scope", text: scope }),
    hint,
  ]);

  return {
    element,
    setUnits(units) {
      const reached = reachedTier(steps, units);
      steps.forEach((tier, index) => {
        rows[index].dataset.reached = String(tier === reached);
      });
      hint.textContent = wholesaleHint(steps, units);
    },
  };
}
