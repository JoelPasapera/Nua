// @ts-check

/**
 * @file Estadísticas de uso de la tienda.
 * Responsabilidad única: observar lo que pasa en la tienda (qué fichas se
 * abren, qué entra en la lista, si la lista se abre y se envía, qué se busca
 * sin encontrarlo) y contarlo.
 *
 * Solo observa: mira el estado y la página, sin que los demás módulos sepan
 * que existe. Qué se cuenta y cómo viaja está en js/ui/visit-counter.js.
 */

import { normalizeSearchText } from "../domain/analytics-events.js";
import { DEFAULT_QUERY, runQuery } from "../domain/catalog-query.js";
import { entryOf, productsAdded, sentDuringThisPage } from "../domain/visit-signals.js";
import { requireElement } from "../lib/dom.js";

/** @typedef {import("../state/context.js").AppContext} AppContext */
/** @typedef {import("./visit-counter.js").VisitCounter} VisitCounter */

/** Tiempo sin tocar el buscador (ms) para dar una búsqueda por terminada. */
const SEARCH_SETTLE_MS = 2500;

/**
 * Cuenta las fichas de producto que se abren.
 * @param {AppContext} ctx
 * @param {VisitCounter} counter
 * @returns {void}
 */
function watchProductViews(ctx, counter) {
  ctx.store.select(
    (state) => (state.route.name === "product" ? state.route.slug : null),
    (slug) => {
      const product = slug === null ? undefined : ctx.repository.bySlug.get(slug);
      if (product !== undefined) {
        counter.count("view", product.id);
      }
    },
  );
}

/**
 * Cuenta los productos que entran en «Mi lista» y las visitas que tienen algo en ella.
 * @param {AppContext} ctx
 * @param {VisitCounter} counter
 * @returns {void}
 */
function watchList(ctx, counter) {
  ctx.store.select(
    (state) => state.cart,
    (cart, previous) => {
      // La primera llamada (sin lista anterior) trae lo guardado de otra visita: eso no se «añade» ahora.
      if (previous !== undefined) {
        for (const productId of productsAdded(previous, cart)) {
          counter.count("add", productId);
        }
      }
      if (cart.length > 0) {
        counter.countOnce("lista", "funnel", "lista");
      }
    },
  );
}

/**
 * Cuenta las visitas que abren «Mi lista» con productos dentro. Abrirla vacía
 * no es un paso hacia el pedido.
 * @param {AppContext} ctx
 * @param {VisitCounter} counter
 * @returns {void}
 */
function watchListOpening(ctx, counter) {
  const dialog = requireElement("[data-cart-dialog]", HTMLDialogElement);
  const countIfOpen = () => {
    if (dialog.open && ctx.store.getState().cart.length > 0) {
      counter.countOnce("abrir", "funnel", "abrir");
    }
  };
  // Las estadísticas arrancan un poco después que la tienda: puede que la lista ya esté abierta.
  countIfOpen();
  const observer = new MutationObserver(countIfOpen);
  observer.observe(dialog, { attributes: true, attributeFilter: ["open"] });
}

/**
 * Cuenta las visitas que envían su pedido (por WhatsApp, con Yape o pagando en línea).
 * @param {AppContext} ctx
 * @param {VisitCounter} counter
 * @returns {void}
 */
function watchSentOrders(ctx, counter) {
  ctx.store.select(
    (state) => (state.pastOrders.length === 0 ? null : state.pastOrders[0]),
    (latest) => {
      // Cuenta el pedido enviado desde esta página, también si se envió antes de
      // que arrancaran las estadísticas (al volver de pagar en línea se confirma
      // enseguida). Los de visitas anteriores, que la tienda recuerda para
      // «Repetir mi último pedido», no.
      if (latest !== null && sentDuringThisPage(latest.sentAt, performance.timeOrigin)) {
        counter.countOnce("pedido", "funnel", "pedido");
      }
    },
  );
}

/**
 * Cuenta lo que se busca y no se encuentra: es lo que la tienda podría ofrecer.
 * @param {AppContext} ctx
 * @param {VisitCounter} counter
 * @returns {void}
 */
function watchEmptySearches(ctx, counter) {
  let timer = 0;
  /** Búsquedas ya contadas en esta página. */
  /** @type {Set<string>} */
  const counted = new Set();

  ctx.store.select(
    (state) => state.query.text,
    (text) => {
      window.clearTimeout(timer);
      const wanted = normalizeSearchText(text);
      if (wanted === "" || counted.has(wanted)) {
        return;
      }
      // Se espera a que deje de escribir: «jab» no es lo que buscaba quien escribe «jabón».
      timer = window.setTimeout(() => {
        if (ctx.store.getState().query.text !== text) {
          return;
        }
        // Se mira solo el texto: si no sale nada por un filtro (marca, precio), el producto sí existe.
        const result = runQuery({ ...DEFAULT_QUERY, text }, { repository: ctx.repository, searchIndex: ctx.searchIndex, favorites: new Set() });
        if (result.total === 0) {
          counted.add(wanted);
          counter.count("search-empty", wanted);
        }
      }, SEARCH_SETTLE_MS);
    },
  );
}

/**
 * Empieza a contar lo que pasa en la tienda.
 * @param {AppContext} ctx
 * @param {VisitCounter} counter
 * @returns {void}
 */
export function initAnalytics(ctx, counter) {
  counter.countOnce("visita", "session", entryOf(ctx.store.getState()));
  watchProductViews(ctx, counter);
  watchList(ctx, counter);
  watchListOpening(ctx, counter);
  watchSentOrders(ctx, counter);
  watchEmptySearches(ctx, counter);
}
