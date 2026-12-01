// @ts-check

/**
 * @file «Estadísticas» en el panel.
 * Responsabilidad única: pedir al servidor el informe de visitas de la tienda
 * y mostrarlo: cifras de cabecera, visitas a lo largo del tiempo, camino hasta
 * el pedido, productos más vistos y añadidos, búsquedas sin resultado y
 * fallos. Usa la misma clave de GitHub con la que se publica.
 *
 * Qué se cuenta y cómo: js/domain/analytics-events.js. Qué texto y qué cifra
 * lleva cada parte: js/admin/stats/stats-view.js.
 */

import { el, requireElement } from "../../lib/dom.js";
import { fetchStoreStats } from "../../data/events-api.js";
import { readGitHubConfig } from "../github/github-config.js";
import {
  STATS_RANGES,
  countOf,
  entryRows,
  errorRows,
  funnelRows,
  productRows,
  searchRows,
  statTiles,
  visitBars,
  visitSummary,
} from "../stats/stats-view.js";
import { createBarList } from "./charts/bar-list.js";
import { createColumnChart } from "./charts/column-chart.js";

/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../../domain/stats-report.js").StatsReport} StatsReport */
/** @typedef {import("../stats/stats-view.js").StatsRange} StatsRange */

/** Periodo con el que se abre el diálogo. */
const DEFAULT_RANGE = STATS_RANGES[1];

/**
 * Lo que hace falta para dibujar el informe.
 * @typedef {Object} ReportView
 * @property {StatsReport} report
 * @property {StatsRange} range
 * @property {ReadonlyMap<string, string>} productNames  id → nombre, del catálogo abierto en el panel.
 * @property {HTMLElement} scope   El diálogo.
 * @property {AbortSignal} signal  Se aborta cuando este dibujo deja de estar en pantalla.
 */

/**
 * Las cifras de cabecera.
 * @param {StatsReport} report
 * @returns {HTMLElement}
 */
function createTiles(report) {
  return el("dl", { className: "stat-tiles" }, statTiles(report).map((tile) => el("div", { className: "stat-tile" }, [
    el("dt", { className: "stat-tile__label", text: tile.label }),
    el("dd", { className: "stat-tile__value", text: tile.value }),
    el("dd", { className: "stat-tile__note", text: tile.note }),
  ])));
}

/**
 * Los fallos de la tienda: aquí importa el texto, no el tamaño de una barra.
 * @param {StatsReport} report
 * @returns {HTMLElement}
 */
function createErrorList(report) {
  const title = el("h3", { className: "chart__title", text: "Fallos de la tienda" });
  const rows = errorRows(report.errors);
  if (rows.length === 0) {
    return el("section", { className: "chart" }, [title, el("p", { className: "chart__empty", text: "Ningún fallo en este periodo." })]);
  }
  return el("section", { className: "chart" }, [
    title,
    el("ul", { className: "error-list" }, rows.map((row) => el("li", { className: "error-list__item" }, [
      el("span", { className: "error-list__message mono", text: row.message }),
      el("span", { className: "error-list__seen", text: row.seen }),
    ]))),
    el("p", { className: "chart__note", text: "Son errores del código de la tienda en el navegador de algún cliente. Si alguno se repite, compártelo con quien mantiene la tienda." }),
  ]);
}

/**
 * El informe completo de un periodo.
 * @param {ReportView} view
 * @returns {HTMLElement[]}
 */
function createReport(view) {
  const { report, range, productNames, scope, signal } = view;
  if (report.funnel.visits === 0) {
    // Un gráfico entero a cero no dice nada. Los fallos sí pueden existir sin
    // visitas: una tienda que no arranca no llega a contar la visita.
    return report.errors.length === 0 ? [createTiles(report)] : [createTiles(report), createErrorList(report)];
  }

  const byWeek = range.binDays > 1;
  const columns = visitBars(report.daily, range.binDays);

  return [
    createTiles(report),
    createColumnChart({
      title: byWeek ? "Visitas por semana" : "Visitas por día",
      summary: visitSummary(columns),
      columns,
      describe: (value) => countOf(value, "visita", "visitas"),
      tableHeads: [byWeek ? "Semana" : "Día", "Visitas"],
      scope,
      signal,
    }),
    el("div", { className: "stats__pair" }, [
      createBarList({ title: "Camino hasta el pedido", rows: funnelRows(report.funnel), empty: "", scope, signal }),
      createBarList({ title: "Por dónde entran", rows: entryRows(report.entries), empty: "", scope, signal }),
    ]),
    el("div", { className: "stats__pair" }, [
      createBarList({
        title: "Productos más vistos",
        rows: productRows(report.topViewed, productNames, (value) => countOf(value, "vez abierta su ficha", "veces abierta su ficha")),
        empty: "Aún no se abrió ninguna ficha en este periodo.",
        scope,
        signal,
      }),
      createBarList({
        title: "Más añadidos a la lista",
        rows: productRows(report.topAdded, productNames, (value) => countOf(value, "vez añadido", "veces añadido")),
        empty: "Aún no se añadió ningún producto en este periodo.",
        scope,
        signal,
      }),
    ]),
    el("div", { className: "stats__pair" }, [
      createBarList({
        title: "Búsquedas sin resultado",
        rows: searchRows(report.emptySearches),
        empty: "Todo lo que se buscó en este periodo dio algún resultado.",
        scope,
        signal,
      }),
      createErrorList(report),
    ]),
  ];
}

/**
 * Abre el diálogo de estadísticas.
 * @param {AdminStore} admin
 * @returns {void}
 */
function openStatsDialog(admin) {
  const filters = el("div", { className: "segmented order-filters", attrs: { role: "group", "aria-label": "Periodo" } });
  const notice = el("div", { className: "stats__notices" });
  const content = el("div", { className: "stats__content" });
  const body = el("div", { className: "stats" }, [filters, notice, content]);
  const form = el("form", { className: "admin-confirm__body", attrs: { method: "dialog" } }, [
    el("h2", { className: "admin-confirm__title", text: "Estadísticas", attrs: { id: "stats-title" } }),
    body,
    el("p", {
      className: "stats__footnote",
      text: "Son contadores anónimos: no se guarda quién visita la tienda ni se usan cookies. No cuentan tus visitas desde este navegador, ni las de buscadores, ni las de quien tiene activado «No rastrear».",
    }),
    el("div", { className: "admin-confirm__actions" }, [
      el("button", { className: "button", text: "Cerrar", attrs: { type: "submit" } }),
    ]),
  ]);
  const dialog = el("dialog", { className: "dialog admin-confirm admin-confirm--stats", attrs: { "aria-labelledby": "stats-title" } }, [form]);

  /** Termina la vida de los gráficos que hay en pantalla. */
  let drawing = new AbortController();
  /** Número de la última petición: una respuesta que llega tarde no pisa a la más nueva. */
  let latestRequest = 0;
  let range = DEFAULT_RANGE;

  dialog.addEventListener("close", () => {
    drawing.abort();
    dialog.remove();
  });
  document.body.appendChild(dialog);
  dialog.showModal();

  const config = readGitHubConfig();
  if (config === null) {
    content.replaceChildren(el("p", { text: "Para ver las estadísticas, conecta primero GitHub con el botón «Publicar en la tienda». Se usa la misma clave." }));
    return;
  }
  const token = config.token;

  /** @returns {void} */
  function renderFilters() {
    filters.replaceChildren(...STATS_RANGES.map((option) => el("button", {
      className: "segmented__btn order-filters__btn",
      text: option.label,
      attrs: { type: "button", "aria-pressed": String(option === range) },
      on: {
        click: () => {
          range = option;
          renderFilters();
          void load();
        },
      },
    })));
  }

  /**
   * Pide el informe del periodo elegido y lo dibuja. Mientras llega, lo que
   * hubiera en pantalla se queda, atenuado: sin saltos ni huecos.
   * @returns {Promise<void>}
   */
  async function load() {
    latestRequest += 1;
    const request = latestRequest;
    const asked = range;
    content.setAttribute("aria-busy", "true");
    if (content.childElementCount === 0) {
      content.replaceChildren(el("p", { text: "Cargando estadísticas…" }));
    }

    const result = await fetchStoreStats(token, asked.days);
    if (request !== latestRequest || !dialog.isConnected) {
      return;
    }
    content.removeAttribute("aria-busy");
    drawing.abort();
    drawing = new AbortController();

    if (!result.ok) {
      notice.replaceChildren();
      content.replaceChildren(el("p", { className: "field__error", text: result.message }));
      return;
    }

    /** @type {HTMLElement[]} */
    const notices = [];
    if (!result.configured) {
      notices.push(el("p", {
        className: "complaints-admin__notice",
        text: "Aún no hay base de datos en Cloudflare, así que no se cuenta nada. Es la misma que usan los pedidos: sigue los pasos de «Pedidos» en docs/GUIA-DEL-PANEL.md.",
      }));
    } else if (result.report.funnel.visits === 0) {
      notices.push(el("p", {
        className: "stats__hint",
        text: "Aún no hay visitas contadas en este periodo. Se empieza a contar desde que la tienda se publica con esta versión.",
      }));
    }
    notice.replaceChildren(...notices);

    const productNames = new Map(admin.store.getState().products.map((product) => [product.id, product.name]));
    content.replaceChildren(...createReport({ report: result.report, range: asked, productNames, scope: dialog, signal: drawing.signal }));
  }

  renderFilters();
  void load();
}

/**
 * Conecta el botón «Estadísticas».
 * @param {AdminStore} admin
 * @returns {void}
 */
export function initStats(admin) {
  const button = requireElement("[data-stats]", HTMLButtonElement);
  button.addEventListener("click", () => {
    openStatsDialog(admin);
  });
}
