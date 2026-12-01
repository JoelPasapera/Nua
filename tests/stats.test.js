// @ts-check

/**
 * @file Pruebas de las estadísticas propias: qué se cuenta y cómo se limpia,
 * los contadores diarios con sus topes, el informe del panel, la ruta
 * /api/eventos, lo que la tienda decide antes de avisar (qué visitas cuentan,
 * qué fallos, la cola de envío y la memoria de la visita) y lo que el panel
 * muestra (ejes, barras, fichas y listas).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { fakeD1 } from "./helpers/fake-d1.js";
import { DEFAULT_QUERY } from "../js/domain/catalog-query.js";
import { OWNER_STORAGE_KEY } from "../js/domain/owner-mark.js";
import {
  describeError,
  describeStartFailure,
  entryOf,
  mayCountVisits,
  productsAdded,
  sentDuringThisPage,
  sightingFromReason,
} from "../js/domain/visit-signals.js";
import { createVisitMemory } from "../js/data/visit-memory.js";
import { createBatchQueue } from "../js/lib/batch-queue.js";
import { formatCount } from "../js/lib/format.js";
import { axisLabel, countAxis, directlyLabeled, isLabeled, labelEvery } from "../js/admin/stats/chart-scale.js";
import { placeTooltip } from "../js/admin/ui/charts/chart-tooltip.js";
import {
  STATS_RANGES,
  describeDay,
  entryRows,
  errorRows,
  formatShare,
  funnelRows,
  productRows,
  searchRows,
  statTiles,
  visitBars,
  visitSummary,
} from "../js/admin/stats/stats-view.js";
import {
  ERROR_TEXT_MAX,
  MAX_EVENTS_PER_BATCH,
  SEARCH_TEXT_MAX,
  looksAutomated,
  normalizeBatch,
  normalizeErrorText,
  normalizeEvent,
  normalizeSearchText,
} from "../js/domain/analytics-events.js";
import {
  KEEP_DAYS,
  MAX_EVENTS_PER_DAY,
  MAX_KEYS_PER_DAY,
  OVERFLOW_KEY,
  forgetOldCounters,
  groupEvents,
  readReportRows,
  recordEvents,
} from "../server/stats/stats-db.js";
import { EMPTY_ROWS, buildReport, daysEndingOn } from "../js/domain/stats-report.js";
import { MAX_BODY_BYTES, comesFromStore, readStoreStats, recordStoreEvents, requestedDays } from "../server/stats/stats-api.js";

/** Mediodía de Lima del 30 de noviembre de 2026. */
const NOON = new Date("2026-11-30T17:00:00Z");

/** GitHub simulado: solo "ghp_buenobuenobuenobueno" puede escribir. */
/** @type {typeof fetch} */
const github = async (_url, init) => {
  const push = (new Headers(init?.headers).get("Authorization") ?? "").includes("ghp_buenobuenobuenobueno");
  return new Response(JSON.stringify({ permissions: { push } }));
};
const ADMIN = { Authorization: "Bearer ghp_buenobuenobuenobueno" };

/** Un navegador corriente que llama desde la propia tienda. */
const BROWSER = {
  "User-Agent": "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  "Sec-Fetch-Site": "same-origin",
};

/**
 * @param {unknown} body
 * @param {Record<string, string>} [headers]
 * @returns {Request}
 */
function post(body, headers = BROWSER) {
  return new Request("https://nua.pages.dev/api/eventos", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

/**
 * Todas las filas de la tabla, para mirar dentro.
 * @param {import("../server/db.js").D1Database} db
 * @returns {Promise<Array<{ day: string, kind: string, key: string, count: number }>>}
 */
async function allRows(db) {
  const { results } = await db.prepare("SELECT day, kind, key, count FROM eventos ORDER BY day, kind, key").all();
  return results.map((row) => ({ day: String(row.day), kind: String(row.kind), key: String(row.key), count: Number(row.count) }));
}

test("sucesos: solo se aceptan los tipos conocidos y cada dato se limpia", () => {
  assert.deepEqual(normalizeEvent({ kind: "session", key: "portada" }), { kind: "session", key: "portada" });
  assert.equal(normalizeEvent({ kind: "session", key: "otra-cosa" }), null);
  assert.deepEqual(normalizeEvent({ kind: "funnel", key: "pedido" }), { kind: "funnel", key: "pedido" });
  assert.equal(normalizeEvent({ kind: "funnel", key: "portada" }), null);
  assert.deepEqual(normalizeEvent({ kind: "view", key: "p-001" }), { kind: "view", key: "p-001" });
  assert.equal(normalizeEvent({ kind: "view", key: "<script>" }), null);
  assert.equal(normalizeEvent({ kind: "add", key: "x".repeat(41) }), null);
  assert.equal(normalizeEvent({ kind: "desconocido", key: "x" }), null);
  assert.equal(normalizeEvent({ kind: "view" }), null);
  assert.equal(normalizeEvent(null), null);
  assert.equal(normalizeEvent("view"), null);
  // Un tipo que no existe no puede colarse como fila interna de la tabla.
  assert.equal(normalizeEvent({ kind: "_meta", key: "total" }), null);
});

test("búsquedas: se juntan las que solo cambian en mayúsculas, signos o espacios", () => {
  assert.equal(normalizeSearchText("  Jabón   de AVENA!! "), "jabón de avena");
  assert.equal(normalizeSearchText("jabon-de-avena"), "jabon de avena");
  assert.equal(normalizeSearchText("a"), "", "una sola letra no dice qué se buscaba");
  assert.equal(normalizeSearchText("¿?"), "");
  assert.equal(normalizeSearchText("x".repeat(90)).length, SEARCH_TEXT_MAX);
  assert.deepEqual(normalizeEvent({ kind: "search-empty", key: " Cera  de AUTO " }), { kind: "search-empty", key: "cera de auto" });
  assert.equal(normalizeEvent({ kind: "search-empty", key: "!" }), null);
});

test("errores: una sola línea corta", () => {
  assert.equal(normalizeErrorText("TypeError:\n  x is not\ta function "), "TypeError: x is not a function");
  assert.equal(normalizeErrorText("e".repeat(500)).length, ERROR_TEXT_MAX);
  assert.equal(normalizeEvent({ kind: "error", key: "   " }), null);
});

test("un envío: como mucho veinte sucesos, y los inválidos se descartan", () => {
  assert.deepEqual(normalizeBatch("nada"), []);
  assert.deepEqual(normalizeBatch([{ kind: "view", key: "p1" }, { kind: "nope", key: "p1" }, 7]), [{ kind: "view", key: "p1" }]);
  const many = Array.from({ length: 50 }, () => ({ kind: "view", key: "p1" }));
  assert.equal(normalizeBatch(many).length, MAX_EVENTS_PER_BATCH);
});

test("programas que recorren la web: no cuentan como visitas; un teléfono «Cubot», sí", () => {
  assert.equal(looksAutomated("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"), true);
  assert.equal(looksAutomated("Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)"), true);
  assert.equal(looksAutomated("facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)"), true);
  assert.equal(looksAutomated("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36"), true);
  assert.equal(looksAutomated("Mozilla/5.0 (Linux; Android 11; moto g power) Chrome/131.0.0.0 Mobile Safari/537.36 Chrome-Lighthouse"), true);
  assert.equal(looksAutomated("curl/8.5.0"), true);
  assert.equal(looksAutomated(""), true);
  assert.equal(looksAutomated(BROWSER["User-Agent"]), false);
  assert.equal(looksAutomated("Mozilla/5.0 (Linux; Android 9; CUBOT X19 Build/PPR1.180610.011) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36"), false);
  // Los navegadores de Instagram y Facebook son de personas.
  assert.equal(looksAutomated("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 360.0.0.30.80"), false);
});

test("contadores: los sucesos iguales se suman en una fila por día", async () => {
  const db = fakeD1();
  const first = [
    { kind: /** @type {const} */ ("session"), key: "portada" },
    { kind: /** @type {const} */ ("view"), key: "p1" },
    { kind: /** @type {const} */ ("view"), key: "p1" },
    { kind: /** @type {const} */ ("view"), key: "p2" },
  ];
  assert.deepEqual(groupEvents(first), [
    { kind: "session", key: "portada", count: 1 },
    { kind: "view", key: "p1", count: 2 },
    { kind: "view", key: "p2", count: 1 },
  ]);
  assert.equal(await recordEvents(db, first, NOON), 4);
  assert.equal(await recordEvents(db, [{ kind: "view", key: "p1" }], NOON), 1);
  assert.equal(await recordEvents(db, [], NOON), 0);

  assert.deepEqual(await allRows(db), [
    { day: "2026-11-30", kind: "_meta", key: "keys:view", count: 2 },
    { day: "2026-11-30", kind: "_meta", key: "total", count: 5 },
    { day: "2026-11-30", kind: "session", key: "portada", count: 1 },
    { day: "2026-11-30", kind: "view", key: "p1", count: 3 },
    { day: "2026-11-30", kind: "view", key: "p2", count: 1 },
  ]);
});

test("contadores: el día es el de Lima, no el del servidor", async () => {
  const db = fakeD1();
  // 03:00 UTC del 1 de diciembre son las 22:00 del 30 de noviembre en Lima.
  await recordEvents(db, [{ kind: "session", key: "portada" }], new Date("2026-12-01T03:00:00Z"));
  // 06:00 UTC ya es 1 de diciembre también en Lima.
  await recordEvents(db, [{ kind: "session", key: "portada" }], new Date("2026-12-01T06:00:00Z"));
  const days = (await allRows(db)).filter((row) => row.kind === "session").map((row) => row.day);
  assert.deepEqual(days, ["2026-11-30", "2026-12-01"]);
});

test("contadores: pasado el cupo de datos distintos, lo nuevo va a «(otros)» y lo conocido sigue sumando", async () => {
  const db = fakeD1();
  const limit = MAX_KEYS_PER_DAY["search-empty"];
  // Se llena el cupo de búsquedas distintas, de veinte en veinte.
  for (let start = 0; start < limit; start += 20) {
    const batch = Array.from({ length: 20 }, (_, index) => ({ kind: /** @type {const} */ ("search-empty"), key: `busqueda ${start + index}` }));
    await recordEvents(db, batch, NOON);
  }
  const before = (await allRows(db)).filter((row) => row.kind === "search-empty").length;
  assert.equal(before, limit);

  await recordEvents(db, [
    { kind: "search-empty", key: "algo nuevo" },
    { kind: "search-empty", key: "otra cosa nueva" },
    { kind: "search-empty", key: "busqueda 3" },
    { kind: "view", key: "p1" },
  ], NOON);

  const rows = await allRows(db);
  const searches = rows.filter((row) => row.kind === "search-empty");
  assert.equal(searches.length, limit + 1, "solo se añade la fila «(otros)»");
  assert.equal(searches.find((row) => row.key === OVERFLOW_KEY)?.count, 2);
  assert.equal(searches.find((row) => row.key === "busqueda 3")?.count, 2, "una búsqueda que ya tenía fila sigue contando en la suya");
  assert.equal(searches.some((row) => row.key === "algo nuevo"), false);
  assert.equal(rows.find((row) => row.kind === "view" && row.key === "p1")?.count, 1, "los demás tipos no se ven afectados");
  assert.equal(rows.find((row) => row.kind === "_meta" && row.key === "total")?.count, limit + 4);
});

test("contadores: alcanzado el tope diario no se cuenta nada más ese día, pero sí al siguiente", async () => {
  const db = fakeD1();
  await recordEvents(db, [{ kind: "session", key: "portada" }], NOON);
  await db.prepare("UPDATE eventos SET count = ? WHERE kind = '_meta' AND key = 'total'").bind(MAX_EVENTS_PER_DAY).run();

  assert.equal(await recordEvents(db, [{ kind: "session", key: "portada" }], NOON), 0);
  assert.equal((await allRows(db)).find((row) => row.kind === "session")?.count, 1);

  const tomorrow = new Date(NOON.getTime() + 24 * 60 * 60 * 1000);
  assert.equal(await recordEvents(db, [{ kind: "session", key: "portada" }], tomorrow), 1);
});

test("contadores: lo muy antiguo se borra", async () => {
  const db = fakeD1();
  const longAgo = new Date(NOON.getTime() - (KEEP_DAYS + 5) * 24 * 60 * 60 * 1000);
  const recently = new Date(NOON.getTime() - (KEEP_DAYS - 5) * 24 * 60 * 60 * 1000);
  await recordEvents(db, [{ kind: "session", key: "portada" }], longAgo);
  await recordEvents(db, [{ kind: "session", key: "categoria" }], recently);
  await forgetOldCounters(db, NOON);
  const kept = (await allRows(db)).filter((row) => row.kind === "session").map((row) => row.key);
  assert.deepEqual(kept, ["categoria"]);
});

test("informe: una fila por día (también sin visitas), pasos hacia el pedido y listas ordenadas", async () => {
  const db = fakeD1();
  const yesterday = new Date(NOON.getTime() - 24 * 60 * 60 * 1000);
  const lastWeek = new Date(NOON.getTime() - 8 * 24 * 60 * 60 * 1000);

  await recordEvents(db, [
    { kind: "session", key: "portada" },
    { kind: "session", key: "producto" },
    { kind: "view", key: "p1" },
    { kind: "view", key: "p2" },
    { kind: "add", key: "p1" },
    { kind: "funnel", key: "lista" },
    { kind: "funnel", key: "abrir" },
    { kind: "funnel", key: "pedido" },
    { kind: "search-empty", key: "cera de auto" },
    { kind: "error", key: "TypeError: x is not a function (grid.js:10)" },
  ], NOON);
  await recordEvents(db, [
    { kind: "session", key: "categoria" },
    { kind: "view", key: "p1" },
    { kind: "search-empty", key: "cera de auto" },
    { kind: "search-empty", key: "escoba" },
  ], yesterday);
  // Fuera del periodo de siete días: no debe aparecer.
  await recordEvents(db, [{ kind: "session", key: "portada" }, { kind: "view", key: "p9" }], lastWeek);

  const report = buildReport(await readReportRows(db, "2026-11-24"), "2026-11-30", 7);

  assert.equal(report.days, 7);
  assert.equal(report.today, "2026-11-30");
  assert.deepEqual(report.daily.map((day) => day.day), ["2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30"]);
  assert.deepEqual(report.daily[6], { day: "2026-11-30", visits: 2, views: 2, adds: 1 });
  assert.deepEqual(report.daily[5], { day: "2026-11-29", visits: 1, views: 1, adds: 0 });
  assert.deepEqual(report.daily[0], { day: "2026-11-24", visits: 0, views: 0, adds: 0 });

  assert.deepEqual(report.entries, { portada: 1, categoria: 1, producto: 1 });
  assert.deepEqual(report.funnel, { visits: 3, withList: 1, openedList: 1, sentOrder: 1 });
  assert.deepEqual(report.totals, { views: 3, adds: 1, emptySearches: 3, errors: 1 });

  assert.deepEqual(report.topViewed, [
    { key: "p1", count: 2, lastDay: "2026-11-30" },
    { key: "p2", count: 1, lastDay: "2026-11-30" },
  ]);
  assert.deepEqual(report.topAdded, [{ key: "p1", count: 1, lastDay: "2026-11-30" }]);
  assert.deepEqual(report.emptySearches, [
    { key: "cera de auto", count: 2, lastDay: "2026-11-30" },
    { key: "escoba", count: 1, lastDay: "2026-11-29" },
  ]);
  assert.deepEqual(report.errors, [{ key: "TypeError: x is not a function (grid.js:10)", count: 1, lastDay: "2026-11-30" }]);
});

test("informe: sin nada contado sale completo y a cero", () => {
  const report = buildReport(EMPTY_ROWS, "2026-03-02", 3);
  assert.deepEqual(daysEndingOn("2026-03-02", 3), ["2026-02-28", "2026-03-01", "2026-03-02"]);
  assert.deepEqual(report.daily.map((day) => day.visits), [0, 0, 0]);
  assert.deepEqual(report.funnel, { visits: 0, withList: 0, openedList: 0, sentOrder: 0 });
  assert.deepEqual(report.topViewed, []);
});

test("/api/eventos (POST): cuenta lo que envía la tienda y no responde nada", async () => {
  const env = { TIENDA_DB: fakeD1() };
  const response = await recordStoreEvents(post({ events: [{ kind: "session", key: "portada" }, { kind: "view", key: "p1" }, { kind: "x", key: "y" }] }), env, NOON);
  assert.equal(response.status, 204);
  assert.equal(await response.text(), "");
  const rows = await allRows(env.TIENDA_DB);
  assert.equal(rows.find((row) => row.kind === "_meta" && row.key === "total")?.count, 2);

  // sendBeacon manda el texto como text/plain: se lee igual.
  const beacon = post(JSON.stringify({ events: [{ kind: "view", key: "p1" }] }), { ...BROWSER, "Content-Type": "text/plain;charset=UTF-8" });
  assert.equal((await recordStoreEvents(beacon, env, NOON)).status, 204);
  assert.equal((await allRows(env.TIENDA_DB)).find((row) => row.kind === "view")?.count, 2);
});

test("/api/eventos (POST): ni otras webs, ni robots, ni envíos enormes", async () => {
  const env = { TIENDA_DB: fakeD1() };
  const event = { events: [{ kind: "session", key: "portada" }] };

  // Otra web intenta que sus visitantes cuenten aquí.
  assert.equal((await recordStoreEvents(post(event, { ...BROWSER, "Sec-Fetch-Site": "cross-site" }), env, NOON)).status, 403);
  assert.equal(comesFromStore(post(event, { "User-Agent": BROWSER["User-Agent"], Origin: "https://otra.example" })), false);
  assert.equal(comesFromStore(post(event, { "User-Agent": BROWSER["User-Agent"], Origin: "https://nua.pages.dev" })), true);
  assert.equal(comesFromStore(post(event, { "User-Agent": BROWSER["User-Agent"] })), true);

  // Un robot que ejecuta la página: se le responde igual, pero no cuenta.
  const robot = post(event, { ...BROWSER, "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" });
  assert.equal((await recordStoreEvents(robot, env, NOON)).status, 204);

  // Cuerpos que no son un envío.
  assert.equal((await recordStoreEvents(post("esto no es JSON"), env, NOON)).status, 400);
  assert.equal((await recordStoreEvents(post({ events: [{ kind: "error", key: "x".repeat(MAX_BODY_BYTES) }] }), env, NOON)).status, 400);
  assert.equal((await recordStoreEvents(post("7"), env, NOON)).status, 400);

  // Nada de lo anterior llegó a crear la tabla siquiera.
  await recordEvents(env.TIENDA_DB, [], NOON);
  await assert.rejects(allRows(env.TIENDA_DB), /no such table/);

  // Sin base de datos la tienda no nota nada.
  assert.equal((await recordStoreEvents(post(event), {}, NOON)).status, 204);
});

test("/api/eventos (GET): solo el dueño lee el informe", async () => {
  const env = { TIENDA_DB: fakeD1() };
  await recordStoreEvents(post({ events: [{ kind: "session", key: "portada" }, { kind: "view", key: "p1" }] }), env, NOON);

  /** @param {string} query @param {Record<string, string>} [headers] */
  const get = (query, headers = {}) => new Request(`https://nua.pages.dev/api/eventos${query}`, { headers });

  assert.equal((await readStoreStats(get(""), env, github, NOON)).status, 401);
  assert.equal((await readStoreStats(get("", { Authorization: "Bearer ghp_malomalomalomalomalo" }), env, github, NOON)).status, 403);

  const response = await readStoreStats(get("?dias=7", ADMIN), env, github, NOON);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  const data = await response.json();
  assert.equal(data.configured, true);
  assert.equal(data.report.days, 7);
  assert.equal(data.report.daily.length, 7);
  assert.equal(data.report.funnel.visits, 1);
  assert.deepEqual(data.report.topViewed, [{ key: "p1", count: 1, lastDay: "2026-11-30" }]);

  // Sin base de datos el panel recibe un informe vacío y sabe por qué.
  const empty = await (await readStoreStats(get("", ADMIN), {}, github, NOON)).json();
  assert.equal(empty.configured, false);
  assert.equal(empty.report.days, 30);
  assert.equal(empty.report.daily.length, 30);
});

test("/api/eventos (GET): el periodo pedido se acota", () => {
  /** @param {string} query */
  const days = (query) => requestedDays(new URL(`https://nua.pages.dev/api/eventos${query}`));
  assert.equal(days(""), 30);
  assert.equal(days("?dias=7"), 7);
  assert.equal(days("?dias=91"), 91);
  assert.equal(days("?dias=0"), 30);
  assert.equal(days("?dias=9999"), 30);
  assert.equal(days("?dias=7.5"), 30);
  assert.equal(days("?dias=muchos"), 30);
});

/* ------------------------------ En la tienda ------------------------------ */

test("qué visitas se cuentan: ni quien pide no ser seguido, ni el dueño, ni los programas", () => {
  const person = { userAgent: BROWSER["User-Agent"], webdriver: false, asksNotToBeTracked: false, ownerBrowser: false };
  assert.equal(mayCountVisits(person), true);
  assert.equal(mayCountVisits({ ...person, asksNotToBeTracked: true }), false);
  assert.equal(mayCountVisits({ ...person, ownerBrowser: true }), false);
  assert.equal(mayCountVisits({ ...person, webdriver: true }), false);
  assert.equal(mayCountVisits({ ...person, userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1)" }), false);
});

test("por dónde entró la visita", () => {
  /** @type {import("../js/types.js").Route} */
  const catalog = { name: "catalog", params: new URLSearchParams() };
  /** @type {import("../js/types.js").Route} */
  const product = { name: "product", slug: "jabon-de-avena", params: new URLSearchParams() };
  const query = { ...DEFAULT_QUERY };
  assert.equal(entryOf({ route: catalog, query }), "portada");
  assert.equal(entryOf({ route: catalog, query: { ...query, category: "bano" } }), "categoria");
  assert.equal(entryOf({ route: product, query: { ...query, category: "bano" } }), "producto");
});

test("productos añadidos: solo los que no estaban; subir la cantidad u otro aroma no cuenta", () => {
  const before = [{ productId: "p1", variantId: "lavanda", qty: 1 }];
  assert.deepEqual(productsAdded(before, [{ productId: "p1", variantId: "lavanda", qty: 3 }]), []);
  assert.deepEqual(productsAdded(before, [...before, { productId: "p1", variantId: "coco", qty: 1 }]), []);
  assert.deepEqual(productsAdded(before, [...before, { productId: "p2", variantId: "unica", qty: 1 }]), ["p2"]);
  // «Repetir mi último pedido» añade varios de golpe, y uno con dos aromas cuenta una vez.
  assert.deepEqual(productsAdded([], [
    { productId: "p3", variantId: "a", qty: 1 },
    { productId: "p3", variantId: "b", qty: 1 },
    { productId: "p4", variantId: "unica", qty: 2 },
  ]), ["p3", "p4"]);
  assert.deepEqual(productsAdded(before, []), []);
});

test("pedido enviado: cuenta el de esta página, no los que la tienda recuerda de otras visitas", () => {
  const pageOpenedAt = Date.parse("2026-11-30T15:00:00Z");
  assert.equal(sentDuringThisPage(pageOpenedAt + 40000, pageOpenedAt), true);
  assert.equal(sentDuringThisPage(pageOpenedAt - 86400000, pageOpenedAt), false);
});

test("fallos: solo los del código de la tienda, con el archivo y la línea", () => {
  const origin = "https://nua.pages.dev";
  const ours = { name: "TypeError", message: "Uncaught TypeError: x is not a function", source: `${origin}/js/ui/product-grid.js?v=3`, line: 120 };
  assert.equal(describeError(ours, origin), "TypeError: x is not a function (product-grid.js:120)");
  assert.equal(describeError({ ...ours, name: "", message: "x is not defined", line: 0 }, origin), "x is not defined (product-grid.js)");
  assert.equal(describeError({ ...ours, name: "RangeError", message: "Maximum call stack size exceeded" }, origin), "RangeError: Maximum call stack size exceeded (product-grid.js:120)");

  // Extensiones, guiones inyectados por otras aplicaciones y avisos sin detalle.
  assert.equal(describeError({ ...ours, source: "chrome-extension://abcdef/content.js" }, origin), null);
  assert.equal(describeError({ ...ours, source: "https://connect.facebook.net/en_US/sdk.js" }, origin), null);
  assert.equal(describeError({ ...ours, source: `${origin}/p/jabon-de-avena` }, origin), null);
  assert.equal(describeError({ ...ours, source: "" }, origin), null);
  assert.equal(describeError({ ...ours, source: `${origin}.evil.example/js/x.js` }, origin), null);
  assert.equal(describeError({ ...ours, message: "Script error." }, origin), null);

  // La red que se corta o algo que la persona cancela no es un fallo de la tienda.
  assert.equal(describeError({ ...ours, message: "TypeError: Failed to fetch" }, origin), null);
  assert.equal(describeError({ ...ours, name: "AbortError", message: "The user aborted a request." }, origin), null);
  assert.equal(describeError({ ...ours, message: "ResizeObserver loop completed with undelivered notifications." }, origin), null);

  // Un mensaje larguísimo se recorta, pero el lugar se conserva.
  const long = describeError({ ...ours, message: `Error: ${"y".repeat(400)}` }, origin);
  assert.equal(long?.length, ERROR_TEXT_MAX);
  assert.equal(long?.endsWith(" (product-grid.js:120)"), true);
});

test("fallos: de una promesa rechazada se saca el archivo de su traza", () => {
  const error = new TypeError("no se pudo");
  error.stack = "TypeError: no se pudo\n    at init (https://nua.pages.dev/js/ui/cart-drawer.js:88:13)\n    at main (https://nua.pages.dev/js/store-app.js:100:3)";
  assert.deepEqual(sightingFromReason(error), { name: "TypeError", message: "no se pudo", source: "https://nua.pages.dev/js/ui/cart-drawer.js", line: 88 });
  assert.equal(describeError(/** @type {any} */ (sightingFromReason(error)), "https://nua.pages.dev"), "TypeError: no se pudo (cart-drawer.js:88)");

  // Formato de traza de Firefox y Safari.
  error.stack = "init@https://nua.pages.dev/js/ui/cart-drawer.js:88:13\nmain@https://nua.pages.dev/js/store-app.js:100:3";
  assert.equal(sightingFromReason(error)?.line, 88);

  assert.equal(sightingFromReason("cadena suelta"), null);
  assert.equal(sightingFromReason(undefined), null);
  assert.equal(sightingFromReason({ code: 7 }), null);
  assert.deepEqual(sightingFromReason({ message: "sin traza" }), { name: "", message: "sin traza", source: "", line: 0 });
});

test("fallos: si la tienda no arranca se cuenta, salvo que fuera la red", () => {
  assert.equal(describeStartFailure(new SyntaxError("Unexpected token '?'")), "La tienda no arrancó: SyntaxError: Unexpected token '?'");
  assert.equal(describeStartFailure(new TypeError("Failed to fetch dynamically imported module: https://nua.pages.dev/js/store-app.js")), null);
  assert.equal(describeStartFailure(new TypeError("Importing a module script failed.")), null);
  assert.equal(describeStartFailure("nada"), null);
});

test("cola por lotes: junta durante un rato, parte en lotes y se puede vaciar al momento", () => {
  /** @type {number[][]} */
  const sent = [];
  /** @type {Array<{ run: () => void, delayMs: number } | null>} */
  const pendingTimers = [];
  const timers = {
    set: (/** @type {() => void} */ run, /** @type {number} */ delayMs) => pendingTimers.push({ run, delayMs }) - 1,
    clear: (/** @type {number} */ id) => { pendingTimers[id] = null; },
  };
  /** @type {import("../js/lib/batch-queue.js").BatchQueue<number>} */
  const queue = createBatchQueue({ send: (items) => sent.push(items), maxBatch: 3, delayMs: 8000, timers });

  queue.push(1);
  queue.push(2);
  assert.deepEqual(sent, [], "aún no se envía nada");
  assert.equal(queue.size(), 2);
  assert.equal(pendingTimers.length, 1, "un solo temporizador, puesto con el primer elemento");
  assert.equal(pendingTimers[0]?.delayMs, 8000);

  // Pasa el tiempo.
  pendingTimers[0]?.run();
  assert.deepEqual(sent, [[1, 2]]);
  assert.equal(queue.size(), 0);

  // Al llenarse el lote sale sin esperar, y su temporizador se cancela.
  queue.push(3);
  queue.push(4);
  queue.push(5);
  assert.deepEqual(sent, [[1, 2], [3, 4, 5]]);
  assert.equal(pendingTimers[1], null);

  // La página se va: lo pendiente sale ya.
  queue.push(6);
  queue.flush();
  assert.deepEqual(sent, [[1, 2], [3, 4, 5], [6]]);
  queue.flush();
  assert.equal(sent.length, 3, "vaciar una cola vacía no envía nada");
});

test("una vez por visita: se recuerda mientras dure la pestaña, también tras recargar", () => {
  /** @type {Map<string, string>} */
  const saved = new Map();
  const storage = {
    getItem: (/** @type {string} */ key) => saved.get(key) ?? null,
    setItem: (/** @type {string} */ key, /** @type {string} */ value) => { saved.set(key, value); },
  };

  const first = createVisitMemory(storage);
  assert.equal(first.firstTime("visita"), true);
  assert.equal(first.firstTime("visita"), false);
  assert.equal(first.firstTime("pedido"), true);

  // La página se recarga en la misma pestaña.
  const reloaded = createVisitMemory(storage);
  assert.equal(reloaded.firstTime("visita"), false);
  assert.equal(reloaded.firstTime("lista"), true);

  // Sin almacenamiento, o con uno estropeado, se recuerda al menos durante la página.
  const withoutStorage = createVisitMemory(null);
  assert.equal(withoutStorage.firstTime("visita"), true);
  assert.equal(withoutStorage.firstTime("visita"), false);
  const broken = createVisitMemory({ getItem: () => "{esto no es JSON", setItem: () => { throw new Error("lleno"); } });
  assert.equal(broken.firstTime("visita"), true);
  assert.equal(broken.firstTime("visita"), false);
});

test("la tienda y el panel usan la misma marca del dueño", () => {
  const config = readFileSync(new URL("../js/admin/github/github-config.js", import.meta.url), "utf8");
  const counter = readFileSync(new URL("../js/ui/visit-counter.js", import.meta.url), "utf8");
  assert.match(config, /const STORAGE_KEY = OWNER_STORAGE_KEY;/);
  assert.match(counter, /localStorage\.getItem\(OWNER_STORAGE_KEY\)/);
  assert.equal(OWNER_STORAGE_KEY, "nua:admin:github");
});

test("la tienda vigila los fallos antes de arrancar y avisa si no llega a hacerlo", () => {
  const app = readFileSync(new URL("../js/store-app.js", import.meta.url), "utf8");
  const start = app.slice(app.indexOf("export function startStore"));
  assert.match(start, /launch\(watchErrors\(\)\)/, "el vigía se pone antes de arrancar");
  // Las estadísticas no forman parte del arranque: se piden después, en un rato libre.
  assert.match(app, /createIdleQueue\(\)\.push\(\(\) => \{\s+void import\("\.\/ui\/usage-stats\.js"\)/);
  assert.doesNotMatch(app, /^import .*(analytics|visit-counter|events-api)/m);

  const entry = readFileSync(new URL("../js/main.js", import.meta.url), "utf8");
  assert.match(entry, /\.catch\(\(error\) => \{[\s\S]*import\("\.\/boot\/start-failure\.js"\)/);
});

/* ------------------------------ En el panel ------------------------------ */

test("eje del gráfico: marcas enteras, redondas y pocas", () => {
  assert.deepEqual(countAxis(37), { max: 40, ticks: [0, 10, 20, 30, 40] });
  assert.deepEqual(countAxis(3), { max: 3, ticks: [0, 1, 2, 3] });
  assert.deepEqual(countAxis(4), { max: 4, ticks: [0, 1, 2, 3, 4] });
  assert.deepEqual(countAxis(5), { max: 6, ticks: [0, 2, 4, 6] });
  assert.deepEqual(countAxis(128), { max: 150, ticks: [0, 50, 100, 150] });
  assert.deepEqual(countAxis(1000), { max: 1000, ticks: [0, 500, 1000] });
  assert.deepEqual(countAxis(12500), { max: 15000, ticks: [0, 5000, 10000, 15000] });
  // Sin datos sigue habiendo un eje que dibujar.
  assert.deepEqual(countAxis(0), { max: 1, ticks: [0, 1] });
  for (const highest of [1, 7, 23, 99, 101, 640, 9999]) {
    const axis = countAxis(highest);
    assert.ok(axis.max >= highest, `el eje cubre ${highest}`);
    assert.ok(axis.ticks.length <= 5, `pocas marcas para ${highest}`);
    assert.ok(axis.ticks.every(Number.isInteger));
  }
});

test("eje del gráfico: las cifras se escriben enteras hasta 9,999 y abreviadas después", () => {
  assert.equal(axisLabel(1500, 2000), "1,500");
  assert.equal(axisLabel(0, 20000), "0");
  assert.equal(axisLabel(10000, 20000), "10 mil");
  assert.equal(formatCount(1284), "1,284");
  assert.equal(formatCount(999), "999");
  assert.equal(formatCount(1234567), "1,234,567");
});

test("etiquetas bajo las barras: solo las que caben, y la última siempre", () => {
  assert.equal(labelEvery(60, 44), 1, "siete barras anchas: todas");
  assert.equal(labelEvery(20, 44), 3);
  assert.equal(labelEvery(10, 44), 6);
  const labeled = Array.from({ length: 30 }, (_, index) => index).filter((index) => isLabeled(index, 30, 6));
  assert.deepEqual(labeled, [5, 11, 17, 23, 29]);
  assert.equal(isLabeled(6, 7, 1), true);
});

test("cifras escritas sobre las barras: la más alta y la última, no todas", () => {
  assert.deepEqual([...directlyLabeled([2, 9, 4, 1])].sort(), [1, 3]);
  assert.deepEqual([...directlyLabeled([2, 4, 9])], [2], "si la última es la más alta, una sola");
  assert.deepEqual([...directlyLabeled([5, 1, 5, 0])], [2], "máximo repetido: el más reciente; un cero no se rotula");
  assert.deepEqual([...directlyLabeled([0, 0, 0])], []);
  assert.deepEqual([...directlyLabeled([])], []);
});

test("días escritos para el panel, sin depender de la zona horaria del equipo", () => {
  assert.deepEqual(describeDay("2026-11-30"), { weekday: "lun 30", date: "30 nov", long: "lunes 30 de noviembre", dayAndMonth: "30 de noviembre" });
  assert.equal(describeDay("2026-01-01").long, "jueves 1 de enero");
  assert.equal(describeDay("2026-03-01").weekday, "dom 1");
});

test("barras de visitas: por día en periodos cortos y por semana en los largos", () => {
  const week = buildReport(EMPTY_ROWS, "2026-11-30", 7);
  week.daily[6].visits = 4;
  week.daily[0].visits = 9;
  const daily = visitBars(week.daily, 1);
  assert.equal(daily.length, 7);
  assert.deepEqual(daily[6], { tick: "lun 30", name: "lunes 30 de noviembre", value: 4 });
  assert.equal(daily[0].tick, "mar 24");
  assert.equal(visitSummary(daily), "13 visitas en total. El máximo, 9: martes 24 de noviembre.");
  assert.equal(visitSummary(visitBars(buildReport(EMPTY_ROWS, "2026-11-30", 7).daily, 1)), "Sin visitas en este periodo.");

  // Con treinta días, bajo las barras va la fecha y no el día de la semana.
  assert.equal(visitBars(buildReport(EMPTY_ROWS, "2026-11-30", 30).daily, 1)[29].tick, "30 nov");

  const quarter = buildReport(EMPTY_ROWS, "2026-11-30", 91);
  quarter.daily.forEach((day) => { day.visits = 1; });
  const weekly = visitBars(quarter.daily, 7);
  assert.equal(weekly.length, 13);
  assert.ok(weekly.every((bar) => bar.value === 7), "trece semanas completas");
  assert.deepEqual(weekly[12], { tick: "24 nov", name: "Semana del 24 al 30 de noviembre", value: 7 });
  assert.equal(weekly[0].name, "Semana del 1 al 7 de septiembre");
  assert.equal(weekly[4].name, "Semana del 29 de septiembre al 5 de octubre", "una semana a caballo entre dos meses nombra los dos");
  assert.deepEqual(STATS_RANGES.map((range) => [range.days, range.binDays]), [[7, 1], [30, 1], [91, 7]]);
  assert.equal(STATS_RANGES[2].days % 7, 0, "el periodo largo son semanas justas");
});

test("fichas de cabecera y camino hasta el pedido", () => {
  const report = buildReport(EMPTY_ROWS, "2026-11-30", 7);
  report.funnel = { visits: 1280, withList: 400, openedList: 300, sentOrder: 90 };
  report.totals = { views: 3100, adds: 420, emptySearches: 12, errors: 0 };

  const tiles = statTiles(report);
  assert.deepEqual(tiles.map((tile) => [tile.label, tile.value]), [
    ["Visitas", "1,280"],
    ["Fichas vistas", "3,100"],
    ["Añadidos a la lista", "420"],
    ["Visitas con pedido", "90"],
    ["De cada 100 visitas, piden", "7"],
  ]);

  const funnel = funnelRows(report.funnel);
  assert.deepEqual(funnel.map((row) => row.valueText), ["1,280", "400 · 31\u00a0%", "300 · 23\u00a0%", "90 · 7\u00a0%"]);
  assert.deepEqual(funnel.map((row) => row.share), [1, 400 / 1280, 300 / 1280, 90 / 1280]);
  assert.equal(funnel[0].tip, "1,280 visitas");
  assert.equal(funnel[3].tip, "90 visitas, 7\u00a0% de las que abrieron la tienda");

  // Sin visitas no se divide entre cero ni se inventan porcentajes.
  const empty = buildReport(EMPTY_ROWS, "2026-11-30", 7);
  assert.equal(statTiles(empty)[4].value, "–");
  assert.deepEqual(funnelRows(empty.funnel).map((row) => [row.valueText, row.share]), [["0", 0], ["0", 0], ["0", 0], ["0", 0]]);
  // Un paso que supera a las visitas (un pago que volvió en otra pestaña) no desborda la barra.
  assert.equal(funnelRows({ visits: 2, withList: 3, openedList: 1, sentOrder: 1 })[1].share, 1);
  assert.equal(formatShare(0.004), "menos de 1\u00a0%");
  assert.equal(formatShare(0), "0\u00a0%");
});

test("listas: nombres del catálogo, productos retirados y «otros»", () => {
  const names = new Map([["p1", "Jabón de avena"], ["p2", "Cera para pisos"]]);
  const rows = productRows([
    { key: "p1", count: 40, lastDay: "2026-11-30" },
    { key: "p2", count: 10, lastDay: "2026-11-29" },
    { key: "p9", count: 4, lastDay: "2026-11-20" },
    { key: "(otros)", count: 2, lastDay: "2026-11-20" },
  ], names, (value) => `${value} fichas vistas`);
  assert.deepEqual(rows.map((row) => row.label), ["Jabón de avena", "Cera para pisos", "Producto que ya no está (p9)", "Otros productos"]);
  assert.deepEqual(rows.map((row) => row.share), [1, 0.25, 0.1, 0.05]);
  assert.equal(rows[0].valueText, "40");
  assert.equal(rows[0].tip, "40 fichas vistas");

  assert.deepEqual(entryRows({ portada: 5, categoria: 1, producto: 9 }).map((row) => [row.label, row.value]), [
    ["Por la ficha de un producto", 9],
    ["Por la portada", 5],
    ["Por una categoría", 1],
  ]);

  const searches = searchRows([{ key: "cera de auto", count: 3, lastDay: "2026-11-30" }, { key: "escoba", count: 1, lastDay: "2026-11-29" }]);
  assert.deepEqual(searches.map((row) => row.label), ["«cera de auto»", "«escoba»"]);
  assert.equal(searches[1].tip, "1 búsqueda sin resultado");

  assert.deepEqual(errorRows([{ key: "TypeError: x (grid.js:1)", count: 1, lastDay: "2026-11-30" }, { key: "(otros)", count: 7, lastDay: "2026-11-02" }]), [
    { message: "TypeError: x (grid.js:1)", seen: "1 vez · la última, el 30 nov" },
    { message: "Otros fallos (demasiados distintos en un mismo día)", seen: "7 veces · la última, el 2 nov" },
  ]);
});

test("globo de los gráficos: encima de la marca; si no cabe, a su lado, nunca tapando el eje", () => {
  const tip = { width: 120, height: 44 };
  // Con sitio encima: centrado sobre la marca.
  assert.deepEqual(placeTooltip({ left: 300, right: 320, top: 100 }, tip, 800), { left: 250, top: 48 });
  // Pegado a un borde no se sale del gráfico.
  assert.deepEqual(placeTooltip({ left: 4, right: 24, top: 100 }, tip, 800), { left: 0, top: 48 });
  assert.deepEqual(placeTooltip({ left: 780, right: 800, top: 100 }, tip, 800), { left: 680, top: 48 });
  // La columna más alta casi toca el techo: el globo va a su derecha, a la altura de la punta…
  assert.deepEqual(placeTooltip({ left: 300, right: 320, top: 20 }, tip, 800), { left: 328, top: 20 });
  // …o a su izquierda si a la derecha no cabe.
  assert.deepEqual(placeTooltip({ left: 770, right: 790, top: 20 }, tip, 800), { left: 642, top: 20 });
});
