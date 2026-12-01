// @ts-check

/**
 * @file Contadores de la tienda en Cloudflare D1.
 * Responsabilidad única: crear la tabla de contadores si no existe, sumar los
 * sucesos que envía la tienda y leerlos, ya agrupados, para el panel.
 *
 * Cada fila es «tantas veces pasó esto este día»: (día, tipo, dato) → cuenta.
 * No hay filas por visita ni por persona, así que la tabla crece con los días
 * y con los productos, no con el tráfico.
 *
 * Como cualquiera puede llamar a la ruta que cuenta, hay dos topes diarios:
 * uno de sucesos en total y otro de datos distintos por tipo. Lo que pase del
 * segundo se suma a una fila «(otros)» en vez de crear filas sin fin. Para
 * saber cuánto va gastado sin recorrer la tabla, el propio día lleva sus
 * cuentas en unas filas de tipo "_meta".
 */

import { OVERFLOW_LABEL_KEY } from "../../js/domain/analytics-events.js";
import { addDays, limaDate } from "../../js/domain/lima-date.js";

/** @typedef {import("../db.js").D1Database} D1Database */
/** @typedef {import("../db.js").D1Statement} D1Statement */
/** @typedef {import("../../js/domain/analytics-events.js").StoreEvent} StoreEvent */

/**
 * Sucesos iguales de un envío, agrupados: una sola escritura por contador.
 * @typedef {Object} EventGroup
 * @property {string} kind
 * @property {string} key
 * @property {number} count
 */

/** @typedef {import("../../js/domain/stats-report.js").KeyTotal} KeyTotal */
/** @typedef {import("../../js/domain/stats-report.js").ReportRows} ReportRows */

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS eventos (
    day TEXT NOT NULL,
    kind TEXT NOT NULL,
    key TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, kind, key)
  )`,
];

/** Tipo de las filas donde cada día lleva sus propias cuentas. */
const META_KIND = "_meta";

/** Fila con los sucesos contados en el día. */
const META_TOTAL = "total";

/** Prefijo de las filas con los datos distintos de cada tipo ("keys:view"). */
const META_KEYS_PREFIX = "keys:";

/** Sucesos que se cuentan como mucho en un día: protege la cuota gratuita de escrituras de D1. */
export const MAX_EVENTS_PER_DAY = 20000;

/**
 * Datos distintos que caben en un día, por tipo. Los tipos que no aparecen
 * aquí sacan su dato de una lista corta y fija, y no necesitan tope.
 * @type {Readonly<Record<string, number>>}
 */
export const MAX_KEYS_PER_DAY = Object.freeze({
  view: 600,
  add: 600,
  "search-empty": 200,
  error: 100,
});

/** Dato bajo el que se cuenta lo que ya no cabe como fila propia. */
export const OVERFLOW_KEY = OVERFLOW_LABEL_KEY;

/** Días que se conservan. */
export const KEEP_DAYS = 400;

/** Filas de cada lista del informe (más vistos, búsquedas…). */
export const TOP_LIMIT = 15;

const UPSERT_SQL = `INSERT INTO eventos (day, kind, key, count) VALUES (?, ?, ?, ?)
  ON CONFLICT (day, kind, key) DO UPDATE SET count = count + excluded.count
  RETURNING count`;

const UPDATE_ONLY_SQL = "UPDATE eventos SET count = count + ? WHERE day = ? AND kind = ? AND key = ? RETURNING count";

/** Bases ya preparadas en esta instancia. */
const ready = new WeakSet();

/**
 * @param {D1Database} db
 * @returns {Promise<void>}
 */
async function ensureSchema(db) {
  if (ready.has(db)) {
    return;
  }
  await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
  ready.add(db);
}

/**
 * Agrupa los sucesos iguales de un envío.
 * @param {readonly StoreEvent[]} events
 * @returns {EventGroup[]}
 */
export function groupEvents(events) {
  /** @type {Map<string, EventGroup>} */
  const groups = new Map();
  for (const event of events) {
    const id = `${event.kind}\u0000${event.key}`;
    const group = groups.get(id);
    if (group === undefined) {
      groups.set(id, { kind: event.kind, key: event.key, count: 1 });
    } else {
      group.count += 1;
    }
  }
  return [...groups.values()];
}

/**
 * Lo que el día lleva gastado.
 * @param {D1Database} db
 * @param {string} day
 * @returns {Promise<{ total: number, keys: Map<string, number> }>}
 */
async function readUsage(db, day) {
  const { results } = await db.prepare("SELECT key, count FROM eventos WHERE day = ? AND kind = ?").bind(day, META_KIND).all();
  let total = 0;
  /** @type {Map<string, number>} */
  const keys = new Map();
  for (const row of results) {
    const key = String(row.key);
    if (key === META_TOTAL) {
      total = Number(row.count);
    } else if (key.startsWith(META_KEYS_PREFIX)) {
      keys.set(key.slice(META_KEYS_PREFIX.length), Number(row.count));
    }
  }
  return { total, keys };
}

/**
 * Suma un envío de sucesos a los contadores de hoy.
 * @param {D1Database} db
 * @param {readonly StoreEvent[]} events  Ya comprobados (js/domain/analytics-events.js).
 * @param {Date} now
 * @returns {Promise<number>} Sucesos contados (0 si hoy ya se alcanzó el tope).
 */
export async function recordEvents(db, events, now) {
  if (events.length === 0) {
    return 0;
  }
  await ensureSchema(db);
  const day = limaDate(now);
  const usage = await readUsage(db, day);
  if (usage.total >= MAX_EVENTS_PER_DAY) {
    return 0;
  }

  // Primera tanda: cada contador suma lo suyo. Si su tipo ya llenó el cupo de
  // datos distintos, solo se suma a filas que ya existen (no se crean nuevas).
  const groups = groupEvents(events);
  const statements = groups.map((group) => {
    const limit = MAX_KEYS_PER_DAY[group.kind];
    const isFull = limit !== undefined && (usage.keys.get(group.kind) ?? 0) >= limit;
    return isFull
      ? db.prepare(UPDATE_ONLY_SQL).bind(group.count, day, group.kind, group.key)
      : db.prepare(UPSERT_SQL).bind(day, group.kind, group.key, group.count);
  });
  statements.push(db.prepare(UPSERT_SQL).bind(day, META_KIND, META_TOTAL, events.length));
  const outcomes = await db.batch(statements);

  // Segunda tanda, solo si hace falta: apuntar los datos nuevos de cada tipo y
  // pasar a «(otros)» lo que no encontró fila.
  /** @type {Map<string, number>} */
  const newKeys = new Map();
  /** @type {Map<string, number>} */
  const overflow = new Map();
  groups.forEach((group, index) => {
    if (MAX_KEYS_PER_DAY[group.kind] === undefined) {
      return;
    }
    const rows = outcomes[index]?.results ?? [];
    if (rows.length === 0) {
      overflow.set(group.kind, (overflow.get(group.kind) ?? 0) + group.count);
    } else if (Number(rows[0].count) === group.count) {
      // La cuenta que queda es justo lo que se acaba de sumar: la fila es nueva.
      newKeys.set(group.kind, (newKeys.get(group.kind) ?? 0) + 1);
    }
  });

  /** @type {D1Statement[]} */
  const followUp = [];
  for (const [kind, count] of newKeys) {
    followUp.push(db.prepare(UPSERT_SQL).bind(day, META_KIND, META_KEYS_PREFIX + kind, count));
  }
  for (const [kind, count] of overflow) {
    followUp.push(db.prepare(UPSERT_SQL).bind(day, kind, OVERFLOW_KEY, count));
  }
  if (followUp.length > 0) {
    await db.batch(followUp);
  }
  return events.length;
}

/**
 * Filas de una lista del informe.
 * @param {ReadonlyArray<Record<string, unknown>>} rows
 * @returns {KeyTotal[]}
 */
function toKeyTotals(rows) {
  return rows.map((row) => ({ key: String(row.key), count: Number(row.total), lastDay: String(row.lastDay) }));
}

/**
 * Lee, ya agrupado, lo que el panel necesita desde un día (incluido).
 * @param {D1Database} db
 * @param {string} sinceDay  "2026-11-01"
 * @returns {Promise<ReportRows>}
 */
export async function readReportRows(db, sinceDay) {
  await ensureSchema(db);
  const topSql = `SELECT key, SUM(count) AS total, MAX(day) AS lastDay FROM eventos
    WHERE day >= ? AND kind = ? GROUP BY key ORDER BY total DESC, key LIMIT ?`;
  const [daily, fixed, viewed, added, searches, errors] = await db.batch([
    db.prepare("SELECT day, kind, SUM(count) AS total FROM eventos WHERE day >= ? AND kind != ? GROUP BY day, kind").bind(sinceDay, META_KIND),
    db.prepare("SELECT kind, key, SUM(count) AS total FROM eventos WHERE day >= ? AND kind IN ('session', 'funnel') GROUP BY kind, key").bind(sinceDay),
    db.prepare(topSql).bind(sinceDay, "view", TOP_LIMIT),
    db.prepare(topSql).bind(sinceDay, "add", TOP_LIMIT),
    db.prepare(topSql).bind(sinceDay, "search-empty", TOP_LIMIT),
    db.prepare(topSql).bind(sinceDay, "error", TOP_LIMIT),
  ]);
  return {
    daily: daily.results.map((row) => ({ day: String(row.day), kind: String(row.kind), count: Number(row.total) })),
    fixed: fixed.results.map((row) => ({ kind: String(row.kind), key: String(row.key), count: Number(row.total) })),
    viewed: toKeyTotals(viewed.results),
    added: toKeyTotals(added.results),
    searches: toKeyTotals(searches.results),
    errors: toKeyTotals(errors.results),
  };
}

/**
 * Borra los contadores más antiguos que KEEP_DAYS.
 * @param {D1Database} db
 * @param {Date} now
 * @returns {Promise<void>}
 */
export async function forgetOldCounters(db, now) {
  await ensureSchema(db);
  await db.prepare("DELETE FROM eventos WHERE day < ?").bind(addDays(limaDate(now), -KEEP_DAYS)).run();
}
