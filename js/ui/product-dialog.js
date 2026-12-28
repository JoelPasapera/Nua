// @ts-check

/**
 * @file Ficha de producto en un diálogo modal.
 * Responsabilidad única: mostrar el detalle de un producto cuando la ruta es
 * #/producto/<slug> y añadirlo a la lista: con una cantidad si no tiene
 * variantes, o con una cantidad por variante si las tiene.
 *
 * La ruta manda: abrir la ficha es navegar, y cerrarla es volver. Así se puede
 * compartir el enlace de un producto y el botón "Atrás" la cierra.
 */

import { formatSaleEnd } from "../domain/sale-window.js";
import { el, isPlainClick, requireElement } from "../lib/dom.js";
import { formatMoney, pluralize } from "../lib/format.js";
import { isSoldOut } from "../domain/availability.js";
import { brandLines } from "../domain/brand-lines.js";
import { maxQtyFor, unitsOfProduct } from "../domain/cart.js";
import { isOnSale, priceInOrder, shownDiscount, unitsAtBasePrice } from "../domain/line-price.js";
import { galleryPhotos } from "../domain/product-photos.js";
import { DELIVERY_DETAILS, purchaseDetails } from "../domain/purchase-info.js";
import { LOW_STOCK_THRESHOLD } from "../data/commerce-rules.js";
import { createBrandLines } from "./components/brand-lines.js";
import { closeDialog, openDialog, wireDialogDismiss } from "./components/dialog.js";
import { createRating } from "./components/rating.js";
import { createPrice } from "./components/price.js";
import { createQuantityStepper } from "./components/quantity-stepper.js";
import { createHeartIcon, createMiniCard } from "./components/product-card.js";
import { createGallery } from "./components/gallery.js";
import { createPurchaseNotes } from "./components/purchase-notes.js";
import { createVariantOrder } from "./components/variant-order.js";
import { createWholesaleTable } from "./components/wholesale-table.js";

/** @typedef {import("../types.js").Product} Product */
/** @typedef {import("../state/context.js").AppContext} AppContext */
/** @typedef {import("./cart-commands.js").CartCommands} CartCommands */
/** @typedef {import("./components/wholesale-table.js").WholesaleTable} WholesaleTable */

const RELATED_LIMIT = 4;

/**
 * Texto de disponibilidad.
 * @param {Product} product
 * @returns {HTMLElement}
 */
function createStockNote(product) {
  if (isSoldOut(product)) {
    return el("p", { className: "stock-note stock-note--out", text: "Agotado por ahora. Vuelve pronto." });
  }
  if (product.stock <= LOW_STOCK_THRESHOLD) {
    const text = product.stock === 1 ? "Última unidad." : `Últimas ${product.stock} unidades.`;
    return el("p", { className: "stock-note stock-note--low", text });
  }
  return el("p", { className: "stock-note stock-note--ok", text: "Disponible." });
}

/**
 * @param {Product} product
 * @returns {HTMLElement}
 */
function createSpecs(product) {
  const rows = product.specs.flatMap(([term, value]) => [
    el("dt", { text: term }),
    el("dd", { text: value }),
  ]);
  return el("dl", { className: "specs" }, rows);
}

/**
 * Botón para compartir el enlace del producto: menú nativo del sistema si existe
 * (móviles), si no copia el enlace al portapapeles.
 * @param {AppContext} ctx
 * @param {Product} product
 * @returns {HTMLButtonElement}
 */
function createShareButton(ctx, product) {
  // Enlace /p/<slug>: al pegarlo en WhatsApp o Facebook se ve con foto, nombre y precio.
  const url = new URL(`p/${encodeURIComponent(product.slug)}`, document.baseURI).href;

  return el("button", {
    className: "button button--ghost product-detail__share",
    text: "Compartir",
    attrs: { type: "button" },
    on: {
      click: async () => {
        const data = { title: product.name, text: `${product.name} en Núa`, url };
        try {
          if (typeof navigator.share === "function" && navigator.canShare?.(data) !== false) {
            await navigator.share(data);
            return;
          }
          await navigator.clipboard.writeText(url);
          ctx.toast.show("Enlace copiado. Pégalo donde quieras compartirlo.", { tone: "success" });
        } catch (error) {
          // Cancelar el menú de compartir no es un error que haya que mostrar.
          if (error instanceof DOMException && error.name === "AbortError") {
            return;
          }
          ctx.toast.show("No se pudo copiar el enlace. Cópialo desde la barra de direcciones.", { tone: "warning" });
        }
      },
    },
  });
}

/**
 * Migas: marca, departamento y subcategoría. Cada categoría filtra el catálogo,
 * y la marca también si tiene más productos que este.
 * @param {AppContext} ctx
 * @param {Product} product
 * @param {(() => void) | null} onShowBrand  Lleva al catálogo de la marca; null si no hay más productos suyos.
 * @returns {HTMLElement}
 */
function createBreadcrumb(ctx, product, onShowBrand) {
  const department = ctx.repository.departmentOf(product.category);
  /** @type {string[]} */
  const ids = [];
  if (department !== null) {
    ids.push(department);
  }
  if (department !== product.category) {
    ids.push(product.category);
  }

  const links = ids.map((id) =>
    el("button", {
      className: "breadcrumb__link",
      text: ctx.repository.categoriesById.get(id)?.name ?? id,
      attrs: { type: "button" },
      on: {
        click: () => {
          ctx.actions.setCategory(id);
          ctx.navigator.closeProduct();
        },
      },
    }),
  );

  const brand = onShowBrand === null
    ? el("span", { className: "breadcrumb__brand", text: product.brand })
    : el("button", {
      className: "breadcrumb__link breadcrumb__brand",
      text: product.brand,
      attrs: { type: "button", title: `Ver todo lo de ${product.brand}` },
      on: { click: onShowBrand },
    });

  return el("nav", { className: "breadcrumb mono", attrs: { "aria-label": "Ubicación en el catálogo" } }, [
    brand,
    ...links.flatMap((link) => [el("span", { className: "breadcrumb__sep", text: "›", attrs: { "aria-hidden": "true" } }), link]),
  ]);
}

/**
 * Las piezas con las que se compra un producto en su ficha. Cambian según tenga
 * o no variantes; la ficha solo las coloca.
 * @typedef {Object} BuyControls
 * @property {HTMLElement | null} picker      Lista de variantes con su cantidad (null si no tiene).
 * @property {HTMLElement | null} quantity    Cantidad única (null con variantes, o si está agotado).
 * @property {HTMLElement | null} addBar      Barra fija con el botón de añadir (solo con variantes).
 * @property {HTMLElement | null} addButton   Botón de añadir junto a la cantidad (solo sin variantes).
 * @property {() => void} onCartChange        La lista cambió: lo que dependa de ella se pone al día.
 */

/**
 * @param {AppContext} ctx
 * @param {CartCommands} cartCommands
 * @returns {void}
 */
export function initProductDialog(ctx, cartCommands) {
  const dialog = requireElement("[data-product-dialog]", HTMLDialogElement);
  wireDialogDismiss(dialog);

  /** Producto mostrado ahora, para no reconstruir si la ruta no cambia de producto. */
  /** @type {string | null} */
  let shownSlug = null;

  /** Deja de escuchar la lista para la ficha que se estaba mostrando. */
  /** @type {() => void} */
  let stopWatchingCart = () => {};

  /**
   * Compra de un producto sin variantes: una cantidad y un botón.
   * @param {Product} product
   * @param {WholesaleTable | null} wholesale  Su tabla de precio por mayor, si la tiene.
   * @returns {BuyControls}
   */
  function createSingleBuy(product, wholesale) {
    const soldOut = isSoldOut(product);
    const onlyVariant = product.variants[0];

    /** El precio por mayor cuenta lo que ya hay en la lista más lo que se va a añadir. */
    function refreshWholesale() {
      if (wholesale === null) {
        return;
      }
      const inList = unitsOfProduct(ctx.store.getState().cart, product.id);
      const toAdd = soldOut ? 0 : stepper.getValue();
      wholesale.setUnits(inList + toAdd);
    }

    const stepper = createQuantityStepper({
      value: 1,
      min: 1,
      max: Math.max(1, maxQtyFor(product, ctx.settings.limits.maxPerLine)),
      label: "Cantidad",
      onChange: refreshWholesale,
    });
    refreshWholesale();

    const addButton = el("button", {
      className: "button button--large",
      text: soldOut ? "Agotado" : "Añadir a mi lista",
      attrs: { type: "button", disabled: soldOut },
      on: { click: () => cartCommands.add(product, onlyVariant.id, stepper.getValue()) },
    });

    return {
      picker: null,
      quantity: soldOut ? null : stepper.element,
      addBar: null,
      addButton,
      onCartChange: refreshWholesale,
    };
  }

  /**
   * Compra de un producto con variantes: una cantidad por variante y un solo
   * botón, fijo al pie de la ficha, que las añade todas y dice cuántas son y
   * cuánto suman.
   * @param {Product} product
   * @param {WholesaleTable | null} wholesale  Su tabla de precio por mayor, si la tiene.
   * @returns {BuyControls}
   */
  function createVariantBuy(product, wholesale) {
    const soldOut = isSoldOut(product);

    const addButton = el("button", {
      className: "button button--large",
      attrs: { type: "button" },
      on: {
        click: () => {
          const picks = order.getPicks();
          if (picks.size === 0) {
            return;
          }
          // Las filas vuelven a cero antes de añadir: así, cuando la lista cambie, los topes
          // se recalculan sin contar dos veces lo que se acaba de pedir.
          order.clear();
          cartCommands.addPicks(product, picks);
          order.focus();
        },
      },
    });

    /**
     * El botón dice lo que va a pasar: cuántas unidades añade y cuánto cuestan.
     * @param {ReadonlyMap<string, number>} picks
     */
    function refreshAddButton(picks) {
      if (soldOut) {
        addButton.textContent = "Agotado";
        addButton.disabled = true;
        return;
      }

      // El precio por mayor cuenta también lo que ya hay de este producto en la lista.
      const cart = ctx.store.getState().cart;
      const inList = cart.filter((line) => line.productId === product.id);
      const picked = [...picks].map(([variantId, qty]) => ({ variantId, qty }));
      const unitsForWholesale = unitsAtBasePrice(product, [...inList, ...picked]);
      wholesale?.setUnits(unitsForWholesale);

      let units = 0;
      for (const qty of picks.values()) {
        units += qty;
      }
      if (units === 0) {
        addButton.textContent = "Elige las cantidades";
        addButton.disabled = true;
        return;
      }

      let total = 0;
      for (const variant of product.variants) {
        const qty = picks.get(variant.id) ?? 0;
        total += qty * priceInOrder(product, variant, unitsForWholesale);
      }

      addButton.textContent = `Añadir ${pluralize(units, "unidad", "unidades")} · ${formatMoney(total)}`;
      addButton.disabled = false;
    }

    const order = createVariantOrder({
      product,
      getCart: () => ctx.store.getState().cart,
      maxPerLine: ctx.settings.limits.maxPerLine,
      onChange: refreshAddButton,
    });
    refreshAddButton(order.getPicks());

    return {
      picker: order.element,
      quantity: null,
      // Fija al pie mientras se recorre la lista de tipos: el botón siempre queda a mano.
      addBar: el("div", { className: "product-detail__add-bar" }, [addButton]),
      addButton: null,
      onCartChange: () => {
        order.refresh();
        // Lo que hay en la lista cambia el escalón del precio por mayor y, con él, el total del botón.
        refreshAddButton(order.getPicks());
      },
    };
  }

  /**
   * Construye el contenido completo de la ficha.
   * @param {Product} product
   * @returns {{ element: HTMLElement, onCartChange: () => void, onShown: () => void }}
   *   onShown: la ficha ya está en pantalla (lo que necesite medidas se ajusta entonces).
   */
  function buildContent(product) {
    // Las demás líneas de su marca, arriba del todo, para pasar de una a otra sin cerrar la ficha.
    const lines = brandLines(product, ctx.repository);
    const showBrand = () => {
      ctx.actions.showBrand(lines.brandNames);
      ctx.navigator.closeProduct();
    };
    const brandTabs = createBrandLines(lines, { onShowBrand: showBrand });

    const mediaFrame = el("div", { className: "product-detail__media" }, [createGallery(galleryPhotos(product), product.name)]);

    const wholesale = createWholesaleTable(product);
    const buy = product.variants.length > 1 ? createVariantBuy(product, wholesale) : createSingleBuy(product, wholesale);

    const isFavorite = () => ctx.store.getState().favorites.includes(product.id);
    const favoriteButton = el(
      "button",
      {
        className: "button button--ghost product-detail__fav",
        attrs: { type: "button", "aria-pressed": String(isFavorite()) },
        on: {
          click: () => {
            ctx.actions.toggleFavorite(product.id);
            const nowFavorite = isFavorite();
            favoriteButton.setAttribute("aria-pressed", String(nowFavorite));
            favoriteLabel.textContent = nowFavorite ? "Guardado" : "Guardar";
          },
        },
      },
      [createHeartIcon()],
    );
    const favoriteLabel = el("span", { text: isFavorite() ? "Guardado" : "Guardar" });
    favoriteButton.appendChild(favoriteLabel);

    // La rebaja se anuncia junto al precio solo si ese precio es el rebajado (ver `shownPrice`).
    const discount = shownDiscount(product);
    const onSale = isOnSale(product);

    const info = el("div", { className: "product-detail__info" }, [
      createBreadcrumb(ctx, product, lines.total > 1 ? showBrand : null),
      el("h2", { className: "product-detail__title", text: product.name, attrs: { id: "product-dialog-title" } }),
      product.reviews > 0 ? createRating(product.rating, product.reviews) : null,
      el("div", { className: "product-detail__price-row" }, [
        createPrice(product, "l"),
        discount > 0 ? el("span", { className: "badge badge--sale mono", text: `Ahorras ${discount} %` }) : null,
      ]),
      product.saleEndsAt === undefined || !onSale
        ? null
        : el("p", { className: "product-detail__sale-end", text: `Oferta hasta el ${formatSaleEnd(product.saleEndsAt)}.` }),
      wholesale === null ? null : wholesale.element,
      createStockNote(product),
      buy.picker,
      buy.addBar,
      el("div", { className: "product-detail__buy" }, [buy.quantity, buy.addButton, favoriteButton, createShareButton(ctx, product)]),
      // Si llega a mi zona, cuánto tarda y cuánto cuesta: lo que se pregunta quien está a punto de pedir.
      createPurchaseNotes(purchaseDetails(ctx.settings.purchase, DELIVERY_DETAILS), { compact: true }),
      product.description.trim() === "" ? null : el("p", { className: "product-detail__desc", text: product.description }),
      createSpecs(product),
    ]);

    const related = ctx.repository.related(product, RELATED_LIMIT);
    const relatedSection = related.length === 0
      ? null
      : el("section", { className: "product-detail__related", attrs: { "aria-labelledby": "related-title" } }, [
        el("h3", { className: "product-detail__related-title", text: "También te puede servir", attrs: { id: "related-title" } }),
        el("ul", { className: "mini-grid" }, related.map((item) => createMiniCard(item))),
      ]);

    const element = el("div", { className: "product-detail" }, [
      el("button", {
        className: "icon-button product-detail__close",
        attrs: { type: "button", "aria-label": "Cerrar ficha" },
        dataset: { dialogClose: "" },
        text: "×",
      }),
      brandTabs === null ? null : brandTabs.element,
      mediaFrame,
      info,
      relatedSection,
    ]);

    return {
      element,
      onCartChange: buy.onCartChange,
      onShown: () => brandTabs?.revealCurrent(),
    };
  }

  /**
   * @param {Product} product
   * @returns {void}
   */
  function show(product) {
    if (shownSlug === product.slug) {
      openDialog(dialog);
      return;
    }

    // Quien cambia de línea con el teclado sigue en las pestañas: al rehacer la ficha, el foco vuelve a la abierta.
    const focusWasOnTabs = dialog.querySelector(".brand-lines")?.contains(document.activeElement) === true;

    stopWatchingCart();
    const content = buildContent(product);
    dialog.replaceChildren(content.element);
    dialog.scrollTop = 0;
    shownSlug = product.slug;
    // Si la lista cambia con la ficha abierta (desde «Mi lista», por ejemplo), sus topes se ponen al día.
    stopWatchingCart = ctx.store.select((state) => state.cart, content.onCartChange, { immediate: false });
    ctx.actions.markViewed(product.id);

    openDialog(dialog);
    content.onShown();
    if (focusWasOnTabs) {
      const currentTab = dialog.querySelector('.brand-lines [aria-current="page"]');
      if (currentTab instanceof HTMLElement) {
        currentTab.focus();
      }
    }
  }

  function hide() {
    shownSlug = null;
    stopWatchingCart();
    stopWatchingCart = () => {};
    closeDialog(dialog);
  }

  // Al cerrar el diálogo (botón, Escape, fondo), se vuelve a la ruta del catálogo.
  dialog.addEventListener("close", () => {
    shownSlug = null;
    stopWatchingCart();
    stopWatchingCart = () => {};
    ctx.navigator.closeProduct();
  });

  // Relacionados: cambia de ficha sin apilar historial. Con Ctrl o Cmd se abren en otra pestaña, como cualquier enlace.
  dialog.addEventListener("click", (event) => {
    if (!isPlainClick(event)) {
      return;
    }
    const target = event.target;
    const link = target instanceof Element ? target.closest("a[data-slug]") : null;
    if (link instanceof HTMLAnchorElement && link.dataset.slug !== undefined) {
      event.preventDefault();
      ctx.navigator.replaceProduct(link.dataset.slug);
    }
  });

  ctx.store.select(
    (state) => state.route,
    (route) => {
      if (route.name !== "product") {
        hide();
        return;
      }

      const product = ctx.repository.bySlug.get(route.slug);
      if (product === undefined) {
        ctx.toast.show("Ese producto ya no está en el catálogo.", { tone: "warning" });
        location.replace(ctx.navigator.catalogHash());
        return;
      }
      show(product);
    },
  );
}
