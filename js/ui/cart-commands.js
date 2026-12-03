// @ts-check

/**
 * @file Comandos de «Mi lista» con respuesta visible.
 * Responsabilidad única: añadir a la lista y avisar del resultado con un toast,
 * igual desde la tarjeta que desde la ficha.
 */

import { pluralize } from "../lib/format.js";

/** @typedef {import("../types.js").Product} Product */

/**
 * @typedef {Object} CartCommands
 * @property {(product: Product, variantId: string, qty: number) => void} add
 */

/**
 * @param {import("../state/context.js").AppContext} ctx
 * @param {() => void} openCart
 * @returns {CartCommands}
 */
export function createCartCommands(ctx, openCart) {
  return {
    add(product, variantId, qty) {
      const added = ctx.actions.addToCart(product, variantId, qty);

      if (added === 0) {
        ctx.toast.show(`Ya tienes en tu lista todas las unidades disponibles de ${product.name}.`, { tone: "warning" });
        return;
      }

      const variant = ctx.repository.variantOf(product, variantId);
      // Igual que en la cotización: solo el nombre de la variante, sin «tipo» delante.
      const detail = product.variants.length > 1 ? ` (${variant.label})` : "";
      // Si no cabían todas las pedidas, se dice cuántas entraron: el aviso no puede prometer más.
      const message = added < qty
        ? `Añadiste ${pluralize(added, "unidad", "unidades")} de ${product.name}${detail}: es lo máximo disponible.`
        : `Añadiste ${product.name}${detail} a tu lista.`;

      ctx.toast.show(message, {
        tone: "success",
        action: { label: "Ver lista", onClick: openCart },
      });
    },
  };
}
