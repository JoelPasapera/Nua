// @ts-check

/**
 * @file Cajón «Mi lista».
 * Responsabilidad única: mostrar los productos que el cliente eligió, con sus
 * cantidades, aromas y total, y ayudarle a hacer el pedido: enviarlo por
 * WhatsApp al número de la tienda, pagarlo antes con Yape, o copiarlo y
 * compartirlo.
 */

import { markListSent, referenceForList } from "../data/order-session.js";
import { createQuoteDialog } from "./quote-dialog.js";
import { registerOrder } from "../data/orders-api.js";
import { el, requireElement, replaceChildren } from "../lib/dom.js";
import { formatMoney, pluralize } from "../lib/format.js";
import { createProductImage } from "./components/product-image.js";
import { createPurchaseNotes } from "./components/purchase-notes.js";
import { createReorderOffer } from "./components/reorder-offer.js";
import { repeatOrder } from "./reorder-section.js";
import { lineKey, maxQtyForLine } from "../domain/cart.js";
import { formatListDate, formatListText } from "../domain/order-list.js";
import { ORDER_DETAILS, purchaseDetails } from "../domain/purchase-info.js";
import { latestReorderOffer } from "../domain/reorder.js";
// El nombre de la tienda que encabeza el texto compartido (el mismo de los títulos de la página).
import { STORE_NAME } from "../domain/seo-text.js";
import { buildWhatsAppUrl } from "../domain/whatsapp.js";
import { copyText } from "../lib/clipboard.js";
import { createYapeDialog } from "./yape-dialog.js";
import { startOnlineCheckout } from "./online-checkout.js";
import { buildProductHash } from "../core/router.js";
import { closeDialog, openDialog, wireDialogDismiss } from "./components/dialog.js";
import { createQuantityStepper } from "./components/quantity-stepper.js";

/** @typedef {import("../types.js").ResolvedCartLine} ResolvedCartLine */
/** @typedef {import("../types.js").ListSummary} ListSummary */
/** @typedef {import("../state/context.js").AppContext} AppContext */

/**
 * @typedef {Object} CartDrawer
 * @property {() => void} open
 * @property {() => void} close
 */

/**
 * @param {AppContext} ctx
 * @returns {CartDrawer}
 */
export function initCartDrawer(ctx) {
  const dialog = requireElement("[data-cart-dialog]", HTMLDialogElement);
  const body = requireElement("[data-cart-body]", HTMLElement);
  const foot = requireElement("[data-cart-foot]", HTMLElement);
  const date = requireElement("[data-cart-date]", HTMLElement);
  wireDialogDismiss(dialog);

  const yapeDialog = createYapeDialog({
    settings: ctx.settings,
    storeName: STORE_NAME,
    getLines: () => ctx.selectors.resolvedCart(ctx.store.getState()),
    getReference: () => referenceForList(ctx.store.getState().cart),
    onSend: (payerName) => {
      const cart = ctx.store.getState().cart;
      registerOrder(referenceForList(cart), cart, "yape", payerName);
      markListSent(cart);
      ctx.actions.recordSentOrder(referenceForList(cart));
    },
    toast: ctx.toast,
  });

  const quoteDialog = createQuoteDialog({
    settings: ctx.settings,
    getLines: () => ctx.selectors.resolvedCart(ctx.store.getState()),
    getReference: () => referenceForList(ctx.store.getState().cart),
    toast: ctx.toast,
  });

  /* ---------------------------- Líneas ---------------------------- */

  /**
   * @param {ResolvedCartLine} line
   * @returns {HTMLLIElement}
   */
  function createLine(line) {
    const { product, variant } = line;

    const stepper = createQuantityStepper({
      value: line.qty,
      min: 1,
      // El stock es del producto: lo que ya hay en otros aromas o colores se descuenta.
      max: Math.max(1, maxQtyForLine(ctx.store.getState().cart, product, variant.id)),
      label: `Cantidad de ${product.name}`,
      onChange: (qty) => ctx.actions.setLineQty(line.key, qty),
    });

    return el("li", { className: "cart-line", dataset: { key: line.key } }, [
      el("a", { className: "cart-line__media", attrs: { href: buildProductHash(product.slug), tabindex: -1, "aria-hidden": "true" }, dataset: { photoFrame: "" } }, [
        createProductImage(variant.thumbnail ?? product.thumbnail, { size: 120 }),
      ]),
      el("div", { className: "cart-line__info" }, [
        el("a", { className: "cart-line__name", text: product.name, attrs: { href: buildProductHash(product.slug) }, dataset: { closeCart: "" } }),
        product.variants.length > 1 ? el("p", { className: "cart-line__variant", text: `${product.variantName}: ${variant.label}` }) : null,
        el("p", { className: "cart-line__unit mono", text: `${formatMoney(product.price)} c/u` }),
        el("div", { className: "cart-line__controls" }, [
          stepper.element,
          el("button", {
            className: "link-button",
            text: "Quitar",
            attrs: { type: "button", "aria-label": `Quitar ${product.name} de la lista` },
            dataset: { removeKey: line.key },
          }),
        ]),
      ]),
      el("p", { className: "cart-line__total mono", text: formatMoney(line.lineTotal) }),
    ]);
  }

  function createEmptyState() {
    // A quien ya compró se le ofrece lo de la última vez: es lo que más se repite en una tienda de aseo.
    const offer = latestReorderOffer(ctx.store.getState().pastOrders, ctx.repository);
    const reorder = offer === null
      ? null
      : el("section", { className: "cart-empty__reorder", attrs: { "aria-label": "Tu último pedido" } }, [
        el("h3", { className: "cart-empty__reorder-title", text: "¿Lo mismo de la última vez?" }),
        createReorderOffer(offer, { repository: ctx.repository, onRepeat: () => repeatOrder(ctx, offer) }),
      ]);

    return el("div", { className: "cart-empty" }, [
      el("p", { className: "cart-empty__title", text: "Tu lista está vacía." }),
      el("p", { text: "Añade productos desde el catálogo; aquí verás cantidades y total." }),
      reorder,
      el("button", {
        className: offer === null ? "button" : "button button--ghost",
        text: "Ver el catálogo",
        attrs: { type: "button" },
        dataset: { dialogClose: "" },
      }),
    ]);
  }

  /* ---------------------------- Pie: total y acciones de la lista ---------------------------- */

  /**
   * @param {ListSummary} summary
   * @returns {Array<HTMLElement | null>}  null donde una pieza no aplica (la tienda no escribió sus datos de entrega).
   */
  function createFoot(summary) {
    const canShare = typeof navigator.share === "function";

    return [
      el("dl", { className: "summary" }, [
        el("dt", { text: "Productos" }),
        el("dd", { className: "mono", text: pluralize(summary.itemCount, "unidad", "unidades") }),
        el("dt", { className: "summary__total", text: "Total" }),
        el("dd", { className: "mono summary__total", text: formatMoney(summary.total) }),
      ]),
      el("p", {
        className: "list-hint",
        text: ctx.settings.pagos.mercadoPago
          ? "Envíanos tu pedido por WhatsApp, o págalo antes en línea con tarjeta o Yape."
          : "Envíanos tu pedido por WhatsApp. Si quieres, págalo antes con Yape y adjunta la captura.",
      }),
      // Dónde entrega la tienda y cómo se paga, si lo escribió en el panel.
      createPurchaseNotes(purchaseDetails(ctx.settings.purchase, ORDER_DETAILS), { compact: true }),
      el("div", { className: "list-actions" }, [
        // Enlace (y no botón): el navegador lo abre sin bloqueos de ventanas emergentes.
        el("a", {
          className: "button button--large button--whatsapp",
          text: "Enviar pedido por WhatsApp",
          attrs: { href: buildWhatsAppUrl(ctx.settings.whatsapp, listText()), target: "_blank", rel: "noopener" },
          dataset: { listWhatsapp: "" },
        }),
        // Solo si la tienda activó el cobro automático en el panel.
        ctx.settings.pagos.mercadoPago
          ? el("button", { className: "button button--large", text: "Pagar en línea (tarjeta o Yape)", attrs: { type: "button" }, dataset: { listOnline: "" } })
          : null,
        el("button", {
          className: ctx.settings.pagos.mercadoPago ? "button button--ghost button--large" : "button button--large button--yape",
          text: ctx.settings.pagos.mercadoPago ? "Yapear al celular de la tienda" : "Pagar con Yape",
          attrs: { type: "button" },
          dataset: { listYape: "" },
        }),
        el("button", {
          className: "button button--ghost list-quote",
          text: "Cotización en PDF",
          attrs: { type: "button" },
          dataset: { listQuote: "" },
        }),
      ]),
      el("div", { className: "list-more" }, [
        el("button", { className: "link-button", text: "Copiar lista", attrs: { type: "button" }, dataset: { listShare: "copy" } }),
        canShare ? el("button", { className: "link-button", text: "Compartir", attrs: { type: "button" }, dataset: { listShare: "share" } }) : null,
        el("button", { className: "link-button list-clear", text: "Vaciar lista", attrs: { type: "button" }, dataset: { listClear: "" } }),
      ]),
      // Aquí se envía el pedido: es donde toca decir qué pasa con los datos.
      el("p", { className: "list-privacy" }, [
        "Al enviar tu pedido usamos tus datos solo para atenderlo. ",
        el("a", { text: "Política de privacidad", attrs: { href: "privacidad", target: "_blank", rel: "noopener" } }),
      ]),
    ];
  }

  /* ---------------------------- Pintado ---------------------------- */

  /**
   * Conserva el foco en la misma línea tras repintar (por ejemplo, al pulsar +).
   * @returns {() => void}
   */
  function rememberFocus() {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !dialog.contains(active)) {
      return () => {};
    }
    const key = active.closest("[data-key]")?.getAttribute("data-key");
    const label = active.getAttribute("aria-label");
    return () => {
      if (key === null || key === undefined || label === null) {
        return;
      }
      const line = body.querySelector(`[data-key="${CSS.escape(key)}"]`);
      const match = line?.querySelector(`[aria-label="${CSS.escape(label)}"]`);
      if (match instanceof HTMLElement && !match.hasAttribute("disabled")) {
        match.focus();
      }
    };
  }

  ctx.store.select(
    (state) => ({ lines: ctx.selectors.resolvedCart(state), summary: ctx.selectors.listSummary(state) }),
    ({ lines, summary }) => {
      const restoreFocus = rememberFocus();
      // La fecha deja claro, en una captura, de cuándo es la lista.
      date.textContent = lines.length === 0 ? "" : `Lista del ${formatListDate(new Date())}`;

      if (lines.length === 0) {
        replaceChildren(body, [createEmptyState()]);
        replaceChildren(foot, []);
        foot.hidden = true;
        return;
      }

      replaceChildren(body, [el("ul", { className: "cart-lines" }, lines.map(createLine))]);
      replaceChildren(foot, createFoot(summary));
      foot.hidden = false;
      restoreFocus();
    },
    { shallow: true },
  );

  /* ---------------------------- Acciones ---------------------------- */

  /**
   * Código del pedido de la lista actual (el mismo mientras la lista no cambie).
   * @returns {string}
   */
  function currentReference() {
    return referenceForList(ctx.store.getState().cart);
  }

  /** @returns {string} */
  function listText() {
    return formatListText(ctx.selectors.resolvedCart(ctx.store.getState()), STORE_NAME, new Date(), null, currentReference());
  }

  async function copyList() {
    if (await copyText(listText())) {
      ctx.toast.show("Lista copiada.", { tone: "success" });
    } else {
      ctx.toast.show("No se pudo copiar. Usa «Enviar pedido por WhatsApp» o toma una captura.", { tone: "warning" });
    }
  }

  async function shareList() {
    try {
      await navigator.share({ title: `Mi lista ${STORE_NAME}`, text: listText() });
    } catch (error) {
      // Cerrar el menú de compartir no es un error.
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      await copyList();
    }
  }

  function clearWithUndo() {
    const previous = ctx.store.getState().cart;
    ctx.actions.clearCart();
    ctx.toast.show("Vaciaste tu lista.", { action: { label: "Deshacer", onClick: () => ctx.actions.restoreCart(previous) } });
  }

  /** @param {string} key */
  function removeWithUndo(key) {
    const cart = ctx.store.getState().cart;
    const index = cart.findIndex((line) => lineKey(line.productId, line.variantId) === key);
    const line = cart[index];
    if (line === undefined) {
      return;
    }
    const name = ctx.repository.byId.get(line.productId)?.name ?? "El producto";
    ctx.actions.removeLine(key);
    ctx.toast.show(`Quitaste ${name} de tu lista.`, {
      action: { label: "Deshacer", onClick: () => ctx.actions.restoreLine(line, index) },
    });
  }

  /**
   * Prepara el enlace de WhatsApp justo antes de que el navegador lo siga, y
   * registra el pedido en la tienda sin esperar (el enlace abre WhatsApp igual).
   *
   * El texto se rehace en el clic y no al pintar: si la pestaña lleva abierta
   * más de un día, el código de la lista pudo renovarse, y el mensaje debe
   * llevar el mismo código que se registra.
   * @param {HTMLAnchorElement} link
   * @returns {void}
   */
  function sendByWhatsApp(link) {
    const cart = ctx.store.getState().cart;
    link.href = buildWhatsAppUrl(ctx.settings.whatsapp, listText());
    registerOrder(referenceForList(cart), cart, "whatsapp");
    markListSent(cart);
    // Queda anotado en este navegador, para ofrecer repetirlo otro día.
    ctx.actions.recordSentOrder(referenceForList(cart));
  }

  // Abrir el enlace con el botón central (pestaña nueva) también envía el pedido.
  dialog.addEventListener("auxclick", (event) => {
    const target = event.target;
    const link = event.button === 1 && target instanceof Element ? target.closest("[data-list-whatsapp]") : null;
    if (link instanceof HTMLAnchorElement) {
      sendByWhatsApp(link);
    }
  });

  dialog.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }

    const removeButton = target.closest("[data-remove-key]");
    if (removeButton instanceof HTMLElement) {
      removeWithUndo(removeButton.dataset.removeKey ?? "");
      return;
    }

    const shareButton = target.closest("[data-list-share]");
    if (shareButton instanceof HTMLElement) {
      void (shareButton.dataset.listShare === "share" ? shareList() : copyList());
      return;
    }

    const whatsappLink = target.closest("[data-list-whatsapp]");
    if (whatsappLink instanceof HTMLAnchorElement) {
      sendByWhatsApp(whatsappLink);
      return;
    }

    const onlineButton = target.closest("[data-list-online]");
    if (onlineButton instanceof HTMLButtonElement) {
      void startOnlineCheckout(ctx, onlineButton);
      return;
    }

    if (target.closest("[data-list-quote]") !== null) {
      quoteDialog.open();
      return;
    }

    if (target.closest("[data-list-yape]") !== null) {
      yapeDialog.open();
      return;
    }

    if (target.closest("[data-list-clear]") !== null) {
      clearWithUndo();
      return;
    }

    if (target.closest("[data-close-cart]") !== null) {
      closeDialog(dialog);
    }
  });

  for (const trigger of document.querySelectorAll("[data-cart-open]")) {
    trigger.addEventListener("click", () => openDialog(dialog));
  }

  return {
    open: () => openDialog(dialog),
    close: () => closeDialog(dialog),
  };
}
