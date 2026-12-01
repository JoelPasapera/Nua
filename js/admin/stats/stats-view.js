// @ts-check

/**
 * @file Lo que se muestra en «Estadísticas».
 * Responsabilidad única: convertir el informe del servidor
 * (js/domain/stats-report.js) en los textos y las cifras que dibuja el panel:
 * las fichas de cabecera, las barras de visitas, el camino hasta el pedido y
 * las listas. Funciones puras: se prueban en Node.
 */

import { OVERFLOW_LABEL_KEY } from "../../domain/analytics-events.js";
import { formatCount } from "../../lib/format.js";

/** @typedef {import("../../domain/stats-report.js").StatsReport} StatsReport */
/** @typedef {import("../../domain/stats-report.js").DayStats} DayStats */
/** @typedef {import("../../domain/stats-report.js").KeyTotal} KeyTotal */

/**
 * Periodo que se puede elegir.
 * @typedef {Object} StatsRange
 * @property {string} id
 * @property {string} label    Texto del botón.
 * @property {number} days     Días que se piden al servidor, hoy incluido.
 * @property {number} binDays  Días que junta cada barra: 1 (por día) o 7 (por semana).
 */

/**
 * Una barra del gráfico de visitas.
 * @typedef {Object} VisitBar
 * @property {string} tick   Etiqueta corta para el eje ("lun 24", "24 nov").
 * @property {string} name   Nombre completo ("lunes 24 de noviembre", "Semana del 24 al 30 de noviembre").
 * @property {number} value  Visitas.
 */

/**
 * Una cifra de cabecera.
 * @typedef {Object} StatTile
 * @property {string} label
 * @property {string} value
 * @property {string} note  Qué significa, en una línea.
 */

/**
 * Una fila de una lista con barras.
 * @typedef {Object} BarRow
 * @property {string} label
 * @property {number} value
 * @property {string} valueText  Lo que se escribe en la punta de la barra ("40", "40 · 31 %").
 * @property {number} share      Largo de la barra, de 0 a 1.
 * @property {string} tip        Lo que dice el globo junto al nombre ("40 fichas vistas").
 */

/**
 * Un fallo de la tienda.
 * @typedef {Object} ErrorRow
 * @property {string} message
 * @property {string} seen  "3 veces · la última, el 30 nov".
 */

/**
 * Periodos del selector. «3 meses» son 13 semanas justas (91 días), para que
 * todas las barras semanales abarquen siete días.
 * @type {readonly StatsRange[]}
 */
export const STATS_RANGES = Object.freeze([
  { id: "7", label: "7 días", days: 7, binDays: 1 },
  { id: "30", label: "30 días", days: 30, binDays: 1 },
  { id: "91", label: "3 meses", days: 91, binDays: 7 },
]);

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const WEEKDAYS_SHORT = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/**
 * Una cantidad con su nombre: (1280, "visita", "visitas") → "1,280 visitas".
 * @param {number} count
 * @param {string} singular
 * @param {string} plural
 * @returns {string}
 */
export function countOf(count, singular, plural) {
  return `${formatCount(count)} ${count === 1 ? singular : plural}`;
}

/** Espacio que no se parte: la cifra y su signo no quedan en líneas distintas. */
const NO_BREAK_SPACE = "\u00a0";

/**
 * Las partes de un día "AAAA-MM-DD". No depende de la zona horaria del equipo.
 * @param {string} day
 * @returns {{ weekday: number, date: number, month: number }}
 */
function partsOf(day) {
  const [year, month, date] = day.split("-").map(Number);
  return { weekday: new Date(Date.UTC(year, month - 1, date)).getUTCDay(), date, month: month - 1 };
}

/**
 * Un día escrito de tres maneras.
 * @param {string} day  "2026-11-30"
 * @returns {{ weekday: string, date: string, long: string, dayAndMonth: string }}
 *   "lun 30", "30 nov", "lunes 30 de noviembre" y "30 de noviembre".
 */
export function describeDay(day) {
  const { weekday, date, month } = partsOf(day);
  return {
    weekday: `${WEEKDAYS_SHORT[weekday]} ${date}`,
    date: `${date} ${MONTHS_SHORT[month]}`,
    long: `${WEEKDAYS[weekday]} ${date} de ${MONTHS[month]}`,
    dayAndMonth: `${date} de ${MONTHS[month]}`,
  };
}

/**
 * Un tanto por uno como porcentaje: 0.314 → "31 %". Lo que no llega a 1 % no
 * se redondea a cero: se dice que es menos de 1 %.
 * @param {number} share
 * @returns {string}
 */
export function formatShare(share) {
  if (share > 0 && share < 0.01) {
    return `menos de 1${NO_BREAK_SPACE}%`;
  }
  return `${Math.round(share * 100)}${NO_BREAK_SPACE}%`;
}

/**
 * Las barras del gráfico de visitas: una por día o, en periodos largos, una
 * por semana.
 * @param {readonly DayStats[]} daily  Del día más antiguo al de hoy.
 * @param {number} binDays             1 o 7.
 * @returns {VisitBar[]}
 */
export function visitBars(daily, binDays) {
  if (binDays <= 1) {
    // Con pocos días se nombra el día de la semana; con muchos, la fecha.
    const fewDays = daily.length <= 10;
    return daily.map((stats) => {
      const day = describeDay(stats.day);
      return { tick: fewDays ? day.weekday : day.date, name: day.long, value: stats.visits };
    });
  }

  /** @type {VisitBar[]} */
  const bars = [];
  for (let start = 0; start < daily.length; start += binDays) {
    const week = daily.slice(start, start + binDays);
    const firstDay = week[0].day;
    const lastDay = week[week.length - 1].day;
    const first = describeDay(firstDay);
    const last = describeDay(lastDay);
    // Dentro de un mismo mes basta nombrarlo una vez: «del 24 al 30 de noviembre».
    const sameMonth = firstDay.slice(0, 7) === lastDay.slice(0, 7);
    const from = sameMonth ? String(Number(firstDay.slice(8, 10))) : first.dayAndMonth;
    bars.push({
      tick: first.date,
      name: `Semana del ${from} al ${last.dayAndMonth}`,
      value: week.reduce((sum, stats) => sum + stats.visits, 0),
    });
  }
  return bars;
}

/**
 * Frase que resume el gráfico de visitas para quien no lo ve.
 * @param {readonly VisitBar[]} bars
 * @returns {string}
 */
export function visitSummary(bars) {
  const total = bars.reduce((sum, bar) => sum + bar.value, 0);
  if (total === 0) {
    return "Sin visitas en este periodo.";
  }
  let peak = bars[0];
  for (const bar of bars) {
    if (bar.value >= peak.value) {
      peak = bar;
    }
  }
  return `${countOf(total, "visita", "visitas")} en total. El máximo, ${formatCount(peak.value)}: ${peak.name}.`;
}

/**
 * Las cifras de cabecera.
 * @param {StatsReport} report
 * @returns {StatTile[]}
 */
export function statTiles(report) {
  const { visits, sentOrder } = report.funnel;
  return [
    { label: "Visitas", value: formatCount(visits), note: "Veces que alguien abrió la tienda." },
    { label: "Fichas vistas", value: formatCount(report.totals.views), note: "Productos que se abrieron para verlos." },
    { label: "Añadidos a la lista", value: formatCount(report.totals.adds), note: "Productos que entraron en «Mi lista»." },
    { label: "Visitas con pedido", value: formatCount(sentOrder), note: "Visitas que enviaron su pedido." },
    {
      label: "De cada 100 visitas, piden",
      value: visits === 0 ? "–" : formatCount(Math.round((sentOrder / visits) * 100)),
      note: "Visitas con pedido entre visitas.",
    },
  ];
}

/**
 * El camino hasta el pedido: cuántas visitas llegan a cada paso. El largo de
 * cada barra es su parte de las visitas.
 * @param {StatsReport["funnel"]} funnel
 * @returns {BarRow[]}
 */
export function funnelRows(funnel) {
  const steps = [
    { label: "Abrieron la tienda", value: funnel.visits },
    { label: "Tuvieron productos en su lista", value: funnel.withList },
    { label: "Abrieron «Mi lista»", value: funnel.openedList },
    { label: "Enviaron el pedido", value: funnel.sentOrder },
  ];
  return steps.map((step, index) => {
    const share = funnel.visits === 0 ? 0 : Math.min(1, step.value / funnel.visits);
    const count = formatCount(step.value);
    const isFirst = index === 0;
    return {
      label: step.label,
      value: step.value,
      valueText: isFirst || funnel.visits === 0 ? count : `${count} · ${formatShare(share)}`,
      share,
      tip: isFirst || funnel.visits === 0
        ? countOf(step.value, "visita", "visitas")
        : `${countOf(step.value, "visita", "visitas")}, ${formatShare(share)} de las que abrieron la tienda`,
    };
  });
}

/**
 * Filas de una lista ordenada: la barra más larga es la del primero.
 * @param {ReadonlyArray<{ label: string, value: number }>} items  De mayor a menor.
 * @param {(value: number) => string} describe  Frase para el globo: (40) → "40 fichas vistas".
 * @returns {BarRow[]}
 */
function rankedRows(items, describe) {
  const highest = items.reduce((max, item) => Math.max(max, item.value), 0);
  return items.map((item) => ({
    label: item.label,
    value: item.value,
    valueText: formatCount(item.value),
    share: highest === 0 ? 0 : item.value / highest,
    tip: describe(item.value),
  }));
}

/**
 * Por dónde entran las visitas.
 * @param {StatsReport["entries"]} entries
 * @returns {BarRow[]}
 */
export function entryRows(entries) {
  const items = [
    { label: "Por la portada", value: entries.portada },
    { label: "Por la ficha de un producto", value: entries.producto },
    { label: "Por una categoría", value: entries.categoria },
  ];
  items.sort((a, b) => b.value - a.value);
  return rankedRows(items, (value) => countOf(value, "visita", "visitas"));
}

/**
 * Productos más vistos o más añadidos, con su nombre.
 * @param {readonly KeyTotal[]} totals             Dato: id de producto.
 * @param {ReadonlyMap<string, string>} names      id → nombre, del catálogo abierto en el panel.
 * @param {(value: number) => string} describe
 * @returns {BarRow[]}
 */
export function productRows(totals, names, describe) {
  const items = totals.map((total) => {
    if (total.key === OVERFLOW_LABEL_KEY) {
      return { label: "Otros productos", value: total.count };
    }
    return { label: names.get(total.key) ?? `Producto que ya no está (${total.key})`, value: total.count };
  });
  return rankedRows(items, describe);
}

/**
 * Lo que se buscó sin encontrar nada.
 * @param {readonly KeyTotal[]} totals  Dato: lo buscado.
 * @returns {BarRow[]}
 */
export function searchRows(totals) {
  const items = totals.map((total) => ({
    label: total.key === OVERFLOW_LABEL_KEY ? "Otras búsquedas" : `«${total.key}»`,
    value: total.count,
  }));
  return rankedRows(items, (value) => countOf(value, "búsqueda sin resultado", "búsquedas sin resultado"));
}

/**
 * Fallos de la tienda, del más repetido al menos.
 * @param {readonly KeyTotal[]} totals  Dato: el mensaje.
 * @returns {ErrorRow[]}
 */
export function errorRows(totals) {
  return totals.map((total) => ({
    message: total.key === OVERFLOW_LABEL_KEY ? "Otros fallos (demasiados distintos en un mismo día)" : total.key,
    seen: `${countOf(total.count, "vez", "veces")} · la última, el ${describeDay(total.lastDay).date}`,
  }));
}
