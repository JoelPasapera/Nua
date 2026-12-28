// @ts-check

/**
 * @file Comandos de «Mi lista» con respuesta visible.
 * Responsabilidad única: añadir a la lista y avisar del resultado con un toast,
 * igual desde la tarjeta que desde la ficha (una variante o varias a la vez).
 */

import { pluralize } from "../lib/format.js";

/** @typedef {import("../types.js").Product} Product */

/**
 * @typedef {Object} CartCommands
 * @property {(product: Product, variantId: string, qty: number) => void} add
 * @property {(product: Product, picks: ReadonlyMap<string, number>) => void} addPicks
 *   Añade lo marcado en la ficha de un producto con variantes: unidades por variante.
 */

/**
 * @param {import("../state/context.js").AppContext} ctx
 * @param {() => void} openCart
 * @returns {CartCommands}
 */
export function createCartCommands(ctx, openCart) {
  /** Aviso de que ya no cabe ni una unidad más de un producto. */
  /** @param {Product} product */
  function warnNoRoom(product) {
    ctx.toast.show(`Ya tienes en tu lista todas las unidades disponibles de ${product.name}.`, { tone: "warning" });
  }

  /** @param {string} message */
  function confirmAdded(message) {
    ctx.toast.show(message, {
      tone: "success",
      action: { label: "Ver lista", onClick: openCart },
    });
  }

  return {
    add(product, variantId, qty) {
      const added = ctx.actions.addToCart(product, variantId, qty);

      if (added === 0) {
        warnNoRoom(product);
        return;
      }

      const variant = ctx.repository.variantOf(product, variantId);
      // Igual que en la cotización: solo el nombre de la variante, sin «tipo» delante.
      const detail = product.variants.length > 1 ? ` (${variant.label})` : "";
      // Si no cabían todas las pedidas, se dice cuántas entraron: el aviso no puede prometer más.
      const message = added < qty
        ? `Añadiste ${pluralize(added, "unidad", "unidades")} de ${product.name}${detail}: es lo máximo disponible.`
        : `Añadiste ${product.name}${detail} a tu lista.`;

      confirmAdded(message);
    },

    addPicks(product, picks) {
      let wanted = 0;
      for (const qty of picks.values()) {
        wanted += qty;
      }
      const added = ctx.actions.addPicksToCart(product, picks);

      if (added === 0) {
        warnNoRoom(product);
        return;
      }

      const units = pluralize(added, "unidad", "unidades");
      if (added < wanted) {
        // No cabían todas: el aviso dice cuántas entraron, no cuántas se pidieron.
        confirmAdded(`Añadiste ${units} de ${product.name}: es lo máximo disponible.`);
        return;
      }

      // Con una sola variante se la nombra; con varias, basta el total.
      const onlyVariantId = picks.size === 1 ? [...picks.keys()][0] : null;
      const detail = onlyVariantId === null ? "" : ` (${ctx.repository.variantOf(product, onlyVariantId).label})`;
      confirmAdded(`Añadiste ${units} de ${product.name}${detail} a tu lista.`);
    },
  };
}
