// @ts-check

/**
 * @file Gráfico de columnas del panel.
 * Responsabilidad única: dibujar una serie de cuentas a lo largo del tiempo
 * (visitas por día o por semana) como columnas finas sobre un eje, con su
 * globo al señalar cada una y una tabla con los mismos datos.
 *
 * Se dibuja en SVG al ancho real que tiene en pantalla (y se redibuja si
 * cambia), para que el texto conserve su tamaño y quepan las etiquetas justas.
 * Las cuentas del eje y de las etiquetas están en js/admin/stats/chart-scale.js.
 */

import { el } from "../../../lib/dom.js";
import { formatCount } from "../../../lib/format.js";
import { axisLabel, countAxis, directlyLabeled, isLabeled, labelEvery } from "../../stats/chart-scale.js";
import { createChartTooltip } from "./chart-tooltip.js";
import { createMarkExplorer } from "./mark-explorer.js";
import { columnPath, svgEl } from "./svg.js";

/**
 * Una columna.
 * @typedef {Object} Column
 * @property {string} tick   Etiqueta corta para el eje.
 * @property {string} name   Nombre completo, para el globo y la tabla.
 * @property {number} value
 */

/**
 * @typedef {Object} ColumnChartOptions
 * @property {string} title                         "Visitas por día".
 * @property {string} summary                       Frase que resume el gráfico para quien no lo ve.
 * @property {readonly Column[]} columns
 * @property {(value: number) => string} describe   12 → "12 visitas".
 * @property {[string, string]} tableHeads          Cabeceras de la tabla: ["Día", "Visitas"].
 * @property {HTMLElement} scope                    El diálogo que contiene el gráfico.
 * @property {AbortSignal} signal                   Al abortarse (se cierra o se redibuja el informe), el gráfico deja de escuchar.
 */

/** Alto de la zona de columnas (px). */
const PLOT_HEIGHT = 168;

/** Franja superior: sitio para la cifra escrita sobre la columna más alta. */
const TOP_ROOM = 20;

/** Franja inferior: las etiquetas del eje. El alto total del gráfico las incluye. */
const AXIS_ROOM = 24;

/** Grosor máximo de una columna: fina aunque sobre sitio; el resto es aire. */
const MAX_COLUMN = 24;

/** Separación mínima entre columnas vecinas. */
const COLUMN_GAP = 2;

/** Parte de su franja que ocupa una columna como mucho: el resto es aire entre vecinas. */
const COLUMN_SHARE = 0.64;

/** Radio de la punta de las columnas. */
const TIP_RADIUS = 4;

/** Alto de una línea de etiqueta (px), para saber si dos se pisan. */
const LABEL_HEIGHT = 14;

/** Aire mínimo entre dos etiquetas vecinas del eje (px). */
const TICK_GAP = 8;

/** Ancho de un carácter si el navegador no sabe medir el texto (gráfico aún sin pintar). */
const FALLBACK_CHAR_WIDTH = 7;

/**
 * Ancho en pantalla de unos textos, con el estilo de una clase de la hoja de
 * estilos. Se mide de verdad en vez de estimarlo: cada sistema dibuja la letra
 * con un ancho distinto, y de eso depende cuántas etiquetas caben.
 * @param {SVGSVGElement} svg  El dibujo, ya colocado en la página.
 * @param {string} className
 * @param {readonly string[]} texts
 * @returns {number[]}  Un ancho por texto, en el mismo orden.
 */
function measureTexts(svg, className, texts) {
  // Primero se colocan todos y luego se miden todos: el navegador calcula la página una sola vez.
  const probes = texts.map((text) => svgEl("text", { class: className }, [text]));
  svg.append(...probes);
  const widths = probes.map((probe, index) => {
    const measured = probe.getComputedTextLength();
    return measured > 0 ? measured : texts[index].length * FALLBACK_CHAR_WIDTH;
  });
  for (const probe of probes) {
    probe.remove();
  }
  return widths;
}

/** Contador para dar a cada gráfico identificadores propios. */
let chartCount = 0;

/**
 * Tabla con los mismos datos del gráfico.
 * @param {readonly Column[]} columns
 * @param {[string, string]} heads
 * @returns {HTMLDetailsElement}
 */
function createDataTable(columns, heads) {
  const rows = columns.map((column) => el("tr", {}, [
    el("th", { text: column.name, attrs: { scope: "row" } }),
    el("td", { text: formatCount(column.value) }),
  ]));
  return el("details", { className: "chart__data" }, [
    el("summary", { text: "Ver los datos en una tabla" }),
    el("table", { className: "chart__table" }, [
      el("thead", {}, [el("tr", {}, [
        el("th", { text: heads[0], attrs: { scope: "col" } }),
        el("th", { text: heads[1], attrs: { scope: "col" } }),
      ])]),
      el("tbody", {}, rows),
    ]),
  ]);
}

/**
 * Crea el gráfico.
 * @param {ColumnChartOptions} options
 * @returns {HTMLElement}
 */
export function createColumnChart(options) {
  const { columns } = options;
  chartCount += 1;
  const hintId = `chart-hint-${chartCount}`;

  // El dibujo va en su propio contenedor: al redibujar se sustituye entero y el globo, que es su vecino, se queda.
  const canvas = el("div", { className: "chart__canvas" });
  const plot = el("div", {
    className: "chart__plot",
    attrs: { tabindex: 0, role: "group", "aria-label": `${options.title}. ${options.summary}`, "aria-describedby": hintId },
  }, [canvas]);
  const live = el("p", { className: "visually-hidden", attrs: { "aria-live": "polite" } });
  const explorer = createMarkExplorer({
    host: plot,
    tooltip: createChartTooltip(plot),
    live,
    direction: "horizontal",
    scope: options.scope,
    signal: options.signal,
    // Con el teclado se empieza por lo más reciente, que es lo que más se consulta.
    startAt: "last",
  });
  const figure = el("figure", { className: "chart" }, [
    el("figcaption", { className: "chart__title", text: options.title }),
    plot,
    el("p", { className: "visually-hidden", text: "Con las flechas izquierda y derecha se recorren las columnas.", attrs: { id: hintId } }),
    live,
    createDataTable(columns, options.tableHeads),
  ]);

  const values = columns.map((column) => column.value);
  const axis = countAxis(Math.max(0, ...values));
  const capLabels = directlyLabeled(values);
  const axisTexts = axis.ticks.map((tick) => axisLabel(tick, axis.max));
  const height = TOP_ROOM + PLOT_HEIGHT + AXIS_ROOM;
  const baseline = TOP_ROOM + PLOT_HEIGHT;

  /**
   * Dibuja el gráfico para un ancho dado.
   * @param {number} width
   * @returns {void}
   */
  function draw(width) {
    // El dibujo se coloca vacío antes de llenarlo: hace falta que esté en la página para medir sus textos.
    const svg = svgEl("svg", { class: "chart__svg", width, height, viewBox: `0 0 ${width} ${height}`, "aria-hidden": "true" });
    canvas.replaceChildren(svg);

    // Margen izquierdo: lo que ocupe la cifra más ancha del eje.
    const gutter = Math.ceil(Math.max(...measureTexts(svg, "chart__axis", axisTexts))) + 8;
    const tickWidths = measureTexts(svg, "chart__axis", columns.map((column) => column.tick));
    const band = (width - gutter) / columns.length;
    const columnWidth = Math.max(1, Math.min(MAX_COLUMN, band - COLUMN_GAP, band * COLUMN_SHARE));

    /**
     * Centro de la franja de una columna.
     * @param {number} index
     * @returns {number}
     */
    const centerOf = (index) => gutter + index * band + band / 2;

    /**
     * Altura a la que llega una columna. Un valor distinto de cero siempre se
     * ve, aunque sea diminuto frente al máximo.
     * @param {number} value
     * @returns {number}
     */
    const topOf = (value) => baseline - (value === 0 ? 0 : Math.max(2, (value / axis.max) * PLOT_HEIGHT));

    // 1. Líneas de referencia y cifras del eje.
    /** @type {SVGElement[]} */
    const grid = [];
    axis.ticks.forEach((tick, index) => {
      const y = Math.round(baseline - (tick / axis.max) * PLOT_HEIGHT) + 0.5;
      grid.push(svgEl("line", { class: tick === 0 ? "chart__baseline" : "chart__grid", x1: gutter, x2: width, y1: y, y2: y }));
      grid.push(svgEl("text", { class: "chart__axis", x: gutter - 6, y: y + 4, "text-anchor": "end" }, [axisTexts[index]]));
    });

    // 2. Columnas, cada una con su zona sensible.
    /** @type {SVGElement[]} */
    const shapes = [];
    /** @type {import("./mark-explorer.js").ExplorableMark[]} */
    const marks = [];
    columns.forEach((column, index) => {
      const top = topOf(column.value);
      const bar = svgEl("path", { class: "chart__bar", d: columnPath(centerOf(index) - columnWidth / 2, top, columnWidth, baseline - top, TIP_RADIUS) });
      // Toda la franja de la columna responde al puntero, no solo lo pintado.
      const hit = svgEl("rect", { class: "chart__hit", x: gutter + index * band, y: 0, width: band, height });
      shapes.push(bar, hit);
      marks.push({ hit, anchor: bar, value: options.describe(column.value), label: column.name });
    });

    // 3. Etiquetas bajo las columnas, de derecha a izquierda: la última va
    //    siempre, y cada una de las demás solo si no pisa a su vecina.
    /** @type {SVGElement[]} */
    const texts = [];
    const every = labelEvery(band, Math.max(...tickWidths));
    let freeUntil = Number.POSITIVE_INFINITY;
    for (let index = columns.length - 1; index >= 0; index -= 1) {
      if (!isLabeled(index, columns.length, every)) {
        continue;
      }
      // Centrada bajo su columna, salvo que así se salga del dibujo por la derecha.
      const right = Math.min(width, centerOf(index) + tickWidths[index] / 2);
      if (right + TICK_GAP > freeUntil) {
        continue;
      }
      freeUntil = right - tickWidths[index];
      texts.push(svgEl("text", { class: "chart__axis", x: right, y: height - 6, "text-anchor": "end" }, [columns[index].tick]));
    }

    // 4. Cifras escritas sobre las columnas señaladas (la más alta y la última).
    /** Cajas de las cifras ya escritas, para no pisarlas. */
    /** @type {Array<{ left: number, right: number, y: number }>} */
    const capBoxes = [];
    for (const index of [...capLabels].sort((a, b) => values[b] - values[a])) {
      const text = formatCount(values[index]);
      const [textWidth] = measureTexts(svg, "chart__cap", [text]);
      const right = Math.min(width, centerOf(index) + textWidth / 2);
      const box = { left: right - textWidth, right, y: topOf(values[index]) - 6 };
      // Si dos cifras se pisan, se queda la de la columna más alta (se coloca primero).
      const collides = capBoxes.some((other) => box.left < other.right + 4 && other.left < box.right + 4 && Math.abs(box.y - other.y) < LABEL_HEIGHT);
      if (!collides) {
        capBoxes.push(box);
        texts.push(svgEl("text", { class: "chart__cap", x: right, y: box.y, "text-anchor": "end" }, [text]));
      }
    }

    svg.append(...grid, ...shapes, ...texts);
    explorer.setMarks(marks);
  }

  // Se dibuja al ancho que tenga en pantalla, y de nuevo cada vez que cambie.
  let drawnWidth = 0;
  const observer = new ResizeObserver((entries) => {
    const width = Math.floor(entries[0].contentRect.width);
    if (width > 0 && width !== drawnWidth) {
      drawnWidth = width;
      draw(width);
    }
  });
  observer.observe(canvas);
  options.signal.addEventListener("abort", () => observer.disconnect());

  return figure;
}
