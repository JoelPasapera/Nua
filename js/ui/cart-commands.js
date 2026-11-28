// @ts-check

/**
 * @file Comandos de carrito con respuesta visible.
 * Responsabilidad única: añadir al carrito y avisar del resultado con un toast,
 * igual desde la tarjeta que desde la ficha.
 */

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

      if (!added) {
        ctx.toast.show(`Ya tienes en el carrito todas las unidades disponibles de ${product.name}.`, { tone: "warning" });
        return;
      }

      const variant = ctx.repository.variantOf(product, variantId);
      const detail = product.variants.length > 1 ? ` (${product.variantName.toLowerCase()} ${variant.label})` : "";

      ctx.toast.show(`Añadiste ${product.name}${detail} al carrito.`, {
        tone: "success",
        action: { label: "Ver carrito", onClick: openCart },
      });
    },
  };
}
