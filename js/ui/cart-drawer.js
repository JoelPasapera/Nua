// @ts-check

/**
 * @file Cajón «Mi lista».
 * Responsabilidad única: mostrar los productos que el cliente eligió, con sus
 * cantidades, aromas y total, y ayudarle a hacer el pedido: enviarlo por
 * WhatsApp al número de la tienda, pagarlo antes con Yape, o copiarlo y
 * compartirlo (como texto, o como un enlace que abre la misma lista en otro
 * teléfono: js/ui/shared-list.js).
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
import { listPrice, wholesaleOffer } from "../domain/line-price.js";
import { encodeListCode } from "../domain/list-link.js";
import { formatListDate, formatListText } from "../domain/order-list.js";
import { ORDER_DETAILS, purchaseDetails } from "../domain/purchase-info.js";
import { latestReorderOffer } from "../domain/reorder.js";
// El nombre de la tienda que encabeza el texto compartido (el mismo de los títulos de la página).
import { STORE_NAME } from "../domain/seo-text.js";
import { buildWhatsAppUrl } from "../domain/whatsapp.js";
import { copyText } from "../lib/clipboard.js";
import { createYapeDialog } from "./yape-dialog.js";
import { startOnlineCheckout } from "./online-checkout.js";
import { buildListHash, buildProductHash } from "../core/router.js";
import { closeDialog, openDialog, wireDialogDismiss } from "./components/dialog.js";
import { createQuantityStepper } from "./components/quantity-stepper.js";

/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("../types.js").ResolvedCartLine} ResolvedCartLine */
/** @typedef {import("../types.js").ListSummary} ListSummary */
/** @typedef {import("../state/context.js").AppContext} AppContext */

/** Avisos de precio por mayor que se muestran como mucho: más distraen de enviar el pedido. */
const MAX_WHOLESALE_OFFERS = 3;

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
   * Precio de cada unidad de una línea. Si se le aplica el precio por mayor,
   * se dice, con el precio normal tachado al lado.
   * @param {ResolvedCartLine} line
   * @returns {HTMLElement}
   */
  function createUnitPrice(line) {
    const normal = listPrice(line.product, line.variant);
    if (line.unitPrice >= normal) {
      return el("p", { className: "cart-line__unit mono", text: `${formatMoney(line.unitPrice)} c/u` });
    }
    return el("p", { className: "cart-line__unit mono" }, [
      // «por mayor» no se parte: en un teléfono estrecho, el renglón se corta antes o después, no en medio.
      el("span", { className: "cart-line__wholesale", text: `${formatMoney(line.unitPrice)} c/u por\u00a0mayor` }),
      " ",
      el("s", {}, [el("span", { className: "visually-hidden", text: "Precio normal: " }), formatMoney(normal)]),
    ]);
  }

  /**
   * Avisos de precio por mayor: a qué productos de la lista les falta poco para
   * que cada unidad cueste menos. Uno por producto, en el orden de la lista.
   * @param {readonly ResolvedCartLine[]} lines
   * @returns {HTMLElement | null} null si no hay nada que ofrecer.
   */
  function createWholesaleOffers(lines) {
    /** @type {Map<Product, Array<{ variantId: string, qty: number }>>} */
    const picksByProduct = new Map();
    for (const line of lines) {
      const picks = picksByProduct.get(line.product) ?? [];
      picks.push({ variantId: line.variant.id, qty: line.qty });
      picksByProduct.set(line.product, picks);
    }

    /** @type {HTMLElement[]} */
    const items = [];
    for (const [product, picks] of picksByProduct) {
      const offer = wholesaleOffer(product, picks);
      if (offer !== null && items.length < MAX_WHOLESALE_OFFERS) {
        items.push(el("li", {}, [
          el("strong", { text: product.name }),
          `: con ${pluralize(offer.missing, "unidad", "unidades")} más, cada una te sale a ${formatMoney(offer.price)}.`,
        ]));
      }
    }
    if (items.length === 0) {
      return null;
    }
    return el("ul", { className: "list-offers", attrs: { "aria-label": "Precio por mayor a tu alcance" } }, items);
  }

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
      max: Math.max(1, maxQtyForLine(ctx.store.getState().cart, product, variant.id, ctx.settings.limits.maxPerLine)),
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
        createUnitPrice(line),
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
    const offer = latestReorderOffer(ctx.store.getState().pastOrders, ctx.repository, ctx.settings.limits.maxPerLine);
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

  /* ---------------------------- Pie y complementos de la lista ----------------------------
     El cajón tiene dos partes. El pie, fijo, lleva solo lo que hace falta para
     pedir: el total y los dos botones principales. Todo lo demás (cómo se compra
     aquí, las otras formas de pagar o guardar la lista, copiarla, vaciarla) va
     al final de las líneas, en la parte que se desplaza. Así el pie mide siempre
     lo mismo, escriba la tienda lo que escriba en sus datos de entrega, y las
     líneas se ven también en un teléfono pequeño. */

  /**
   * Botón de pago con Yape al celular de la tienda. Es el segundo botón del pie
   * si la tienda no cobra en línea; si cobra, pasa a los complementos.
   * @param {boolean} primary
   * @returns {HTMLButtonElement}
   */
  function createYapeButton(primary) {
    return el("button", {
      className: primary ? "button button--large button--yape" : "button button--ghost button--large",
      text: primary ? "Pagar con Yape" : "Yapear al celular de la tienda",
      attrs: { type: "button" },
      dataset: { listYape: "" },
    });
  }

  /**
   * Lo que acompaña a la lista sin ser el pedido en sí. Va tras la última línea.
   * @returns {HTMLElement}
   */
  function createExtras() {
    const canShare = typeof navigator.share === "function";
    const paysOnline = ctx.settings.pagos.mercadoPago;

    return el("section", { className: "list-extras", attrs: { "aria-label": "Más opciones para tu lista" } }, [
      el("p", {
        className: "list-hint",
        text: paysOnline
          ? "Envíanos tu pedido por WhatsApp, o págalo antes en línea con tarjeta o Yape."
          : "Envíanos tu pedido por WhatsApp. Si quieres, págalo antes con Yape y adjunta la captura.",
      }),
      // Dónde entrega la tienda y cómo se paga, si lo escribió en el panel.
      createPurchaseNotes(purchaseDetails(ctx.settings.purchase, ORDER_DETAILS), { compact: true }),
      el("div", { className: "list-actions" }, [
        paysOnline ? createYapeButton(false) : null,
        el("button", {
          className: "button button--ghost list-quote",
          text: "Cotización en PDF",
          attrs: { type: "button" },
          dataset: { listQuote: "" },
        }),
      ]),
      el("div", { className: "list-more" }, [
        el("button", { className: "link-button", text: "Copiar lista", attrs: { type: "button" }, dataset: { listShare: "copy" } }),
        // El enlace abre esta misma lista en otro teléfono: para armarle el pedido a alguien o pasarlo a la familia.
        el("button", { className: "link-button", text: "Copiar enlace", attrs: { type: "button" }, dataset: { listShare: "link" } }),
        canShare ? el("button", { className: "link-button", text: "Compartir", attrs: { type: "button" }, dataset: { listShare: "share" } }) : null,
        el("button", { className: "link-button list-clear", text: "Vaciar lista", attrs: { type: "button" }, dataset: { listClear: "" } }),
      ]),
    ]);
  }

  /**
   * El pie fijo: el total y cómo pedir.
   * @param {ListSummary} summary
   * @returns {HTMLElement[]}
   */
  function createFoot(summary) {
    const paysOnline = ctx.settings.pagos.mercadoPago;

    return [
      el("dl", { className: "summary" }, [
        el("dt", { text: "Productos" }),
        el("dd", { className: "mono", text: pluralize(summary.itemCount, "unidad", "unidades") }),
        el("dt", { className: "summary__total", text: "Total" }),
        el("dd", { className: "mono summary__total", text: formatMoney(summary.total) }),
      ]),
      el("div", { className: "list-actions" }, [
        // Enlace (y no botón): el navegador lo abre sin bloqueos de ventanas emergentes.
        el("a", {
          className: "button button--large button--whatsapp",
          text: "Enviar pedido por WhatsApp",
          attrs: { href: buildWhatsAppUrl(ctx.settings.whatsapp, listText()), target: "_blank", rel: "noopener" },
          dataset: { listWhatsapp: "" },
        }),
        // El cobro en línea, solo si la tienda lo activó en el panel; si no, Yape al celular de la tienda.
        paysOnline
          ? el("button", { className: "button button--large", text: "Pagar en línea (tarjeta o Yape)", attrs: { type: "button" }, dataset: { listOnline: "" } })
          : createYapeButton(true),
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

      replaceChildren(body, [el("ul", { className: "cart-lines" }, lines.map(createLine)), createWholesaleOffers(lines), createExtras()]);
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

  /**
   * Dirección que abre esta lista en la tienda (js/domain/list-link.js).
   * @returns {string | null}  null si la lista no cabe en un enlace.
   */
  function listUrl() {
    const code = encodeListCode(ctx.store.getState().cart);
    if (code === null) {
      return null;
    }
    // La página de la tienda, sin lo que traiga su dirección (filtros, campañas): solo la lista.
    const url = new URL(document.baseURI);
    url.search = "";
    url.hash = buildListHash(code);
    return url.href;
  }

  async function copyList() {
    if (await copyText(listText())) {
      ctx.toast.show("Lista copiada.", { tone: "success" });
    } else {
      ctx.toast.show("No se pudo copiar. Usa «Enviar pedido por WhatsApp» o toma una captura.", { tone: "warning" });
    }
  }

  async function copyListLink() {
    const url = listUrl();
    if (url === null) {
      ctx.toast.show("Tu lista tiene demasiados productos distintos para un enlace. Usa «Copiar lista».", { tone: "warning" });
      return;
    }
    if (await copyText(url)) {
      ctx.toast.show("Enlace copiado. Quien lo abra verá esta lista y podrá pedirla.", { tone: "success" });
    } else {
      ctx.toast.show("No se pudo copiar el enlace. Usa «Copiar lista» o toma una captura.", { tone: "warning" });
    }
  }

  async function shareList() {
    // Con el enlace, quien la recibe puede abrirla en la tienda; si no cabe en uno, va solo el texto.
    const url = listUrl();
    /** @type {ShareData} */
    const data = { title: `Mi lista ${STORE_NAME}`, text: listText() };
    if (url !== null) {
      data.url = url;
    }
    try {
      await navigator.share(data);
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
      const how = shareButton.dataset.listShare;
      if (how === "share") {
        void shareList();
      } else if (how === "link") {
        void copyListLink();
      } else {
        void copyList();
      }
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
