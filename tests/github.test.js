// @ts-check

/**
 * @file Pruebas de la publicación en GitHub (partes puras, sin red).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { skipWithout } from "./helpers/tools.js";
import { base64ToText, bytesToBase64, gitBlobSha } from "../js/admin/github/git-blob.js";
import { findOrphans, planPublish } from "../js/admin/github/publish-plan.js";
import { RETIRED_FILES, retiredFilesIn } from "../js/admin/github/retired-files.js";
import { GitHubError, createGitHubClient, rateLimitWait } from "../js/admin/github/github-client.js";
import { MONTHLY_BUILDS, budgetLevel, budgetText, daysToNextMonth, monthStart, totalFromLink } from "../js/admin/github/deploy-budget.js";
import { friendlyError } from "../js/admin/ui/github-connect-dialog.js";

/**
 * sha que calcula el propio git para un contenido.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
function realGitSha(bytes) {
  return execFileSync("git", ["hash-object", "--stdin"], { input: bytes }).toString().trim();
}

test("gitBlobSha coincide con git hash-object", { skip: skipWithout("git") }, async () => {
  const samples = [
    new Uint8Array(0),
    new TextEncoder().encode("{\n  \"version\": 2\n}\n"),
    new TextEncoder().encode("Jabón de avena · ñ · 🌿"),
    Uint8Array.from({ length: 200_000 }, (_, i) => (i * 31) % 256),
  ];
  for (const bytes of samples) {
    assert.equal(await gitBlobSha(bytes), realGitSha(bytes));
  }
});

test("bytesToBase64 coincide con Buffer en contenidos grandes", () => {
  const bytes = Uint8Array.from({ length: 300_001 }, (_, i) => (i * 7) % 256);
  assert.equal(bytesToBase64(bytes), Buffer.from(bytes).toString("base64"));
});

test("base64ToText decodifica UTF-8 con saltos de línea", () => {
  const text = "Champú de romero — S/ 24.90";
  const wrapped = Buffer.from(text).toString("base64").replace(/(.{8})/g, "$1\n");
  assert.equal(base64ToText(wrapped), text);
});

test("findOrphans solo mira la carpeta pedida", () => {
  const remote = new Map([
    ["index.html", "a"],
    ["assets/productos/jabon/avena.webp", "b"],
    ["assets/productos/jabon/avena-min.webp", "c"],
    ["assets/productos/viejo/x.webp", "d"],
    ["assets/img/logo.svg", "e"],
  ]);
  const used = new Set(["assets/productos/jabon/avena.webp", "assets/productos/jabon/avena-min.webp"]);
  assert.deepEqual(findOrphans(remote, "assets/productos", used), ["assets/productos/viejo/x.webp"]);
});

test("planPublish sube solo lo cambiado y borra lo que existe", () => {
  const remote = new Map([
    ["data/catalogo.json", "old"],
    ["assets/productos/a.webp", "same"],
    ["assets/productos/b.webp", "gone"],
  ]);
  const plan = planPublish(remote, [
    { path: "data/catalogo.json", sha: "new" },
    { path: "assets/productos/a.webp", sha: "same" },
    { path: "assets/productos/c.webp", sha: "fresh" },
  ], ["assets/productos/b.webp", "assets/productos/no-existe.webp"]);

  assert.deepEqual(plan.uploads.map((file) => file.path), ["data/catalogo.json", "assets/productos/c.webp"]);
  assert.deepEqual(plan.deletions, ["assets/productos/b.webp"]);
  assert.equal(plan.tree.length, 3);
  assert.equal(plan.tree[2].sha, null);
});

test("los archivos retirados se quitan del repositorio al publicar, y sus nombres no se reutilizan", () => {
  // Un repositorio actualizado descomprimiendo encima: conserva dos archivos de versiones anteriores.
  const remote = new Map([
    ["data/catalogo.json", "a"],
    ["js/domain/cart.js", "b"],
    ["js/domain/checkout.js", "c"],
    ["tests/share.test.js", "d"],
  ]);
  assert.deepEqual(retiredFilesIn(remote), ["js/domain/checkout.js", "tests/share.test.js"]);
  const plan = planPublish(remote, [{ path: "data/catalogo.json", sha: "a" }], retiredFilesIn(remote));
  assert.deepEqual(plan.deletions, ["js/domain/checkout.js", "tests/share.test.js"]);
  assert.equal(plan.uploads.length, 0);
  assert.deepEqual(plan.tree.map((entry) => entry.sha), [null, null]);

  // Ya limpio, no hay nada que retirar: publicar sin cambios sigue sin generar commit.
  const clean = new Map([["data/catalogo.json", "a"], ["js/domain/cart.js", "b"]]);
  assert.deepEqual(retiredFilesIn(clean), []);
  assert.equal(planPublish(clean, [{ path: "data/catalogo.json", sha: "a" }], retiredFilesIn(clean)).tree.length, 0);

  // Ningún archivo del programa actual lleva un nombre de la lista: si lo llevara, el panel lo borraría.
  const root = new URL("../", import.meta.url);
  for (const path of RETIRED_FILES) {
    assert.equal(existsSync(new URL(path, root)), false, `${path} está en la lista de retirados y existe en el programa`);
  }
  // Y la lista solo nombra archivos del programa: nunca datos de la tienda ni fotos de productos.
  assert.equal(RETIRED_FILES.some((path) => path.startsWith("data/") || path.startsWith("assets/productos/")), false);
});

test("planPublish sin cambios no genera árbol", () => {
  const remote = new Map([["data/catalogo.json", "x"]]);
  assert.equal(planPublish(remote, [{ path: "data/catalogo.json", sha: "x" }], []).tree.length, 0);
});


test("el panel publica siempre en JoelPasapera/Nua y solo guarda la clave", async () => {
  const store = new Map();
  globalThis.localStorage = /** @type {Storage} */ (/** @type {unknown} */ ({
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  }));
  const config = await import("../js/admin/github/github-config.js");
  assert.equal(config.readGitHubConfig(), null);
  config.saveGitHubToken("github_pat_X");
  assert.deepEqual(JSON.parse(store.get("nua:admin:github")), { token: "github_pat_X" });
  assert.deepEqual(config.readGitHubConfig(), { owner: "JoelPasapera", repo: "Nua", token: "github_pat_X" });
  // Una configuración vieja con otro repositorio guardado se ignora: manda el de la tienda.
  store.set("nua:admin:github", JSON.stringify({ owner: "otro", repo: "x", branch: "dev", token: "t" }));
  assert.deepEqual(config.readGitHubConfig(), { owner: "JoelPasapera", repo: "Nua", token: "t" });
  config.clearGitHubConfig();
  assert.equal(config.readGitHubConfig(), null);
});

/* ---------------------------- Cliente: reintentos y pausas ---------------------------- */

/**
 * Cabeceras mínimas de una respuesta simulada.
 * @param {Record<string, string>} values
 */
function headers(values) {
  return { get: (/** @type {string} */ name) => values[name.toLowerCase()] ?? null };
}

test("rateLimitWait distingue una pausa de GitHub de una falta de permiso", () => {
  const now = Date.parse("2026-11-30T15:00:00Z");
  // Límite secundario (muchas subidas seguidas): Retry-After en segundos.
  assert.equal(rateLimitWait(403, headers({ "retry-after": "30" }), "", now), 30_000);
  assert.equal(rateLimitWait(429, headers({ "retry-after": "5" }), "", now), 5_000);
  // Cupo por hora agotado: se espera hasta que se renueva.
  assert.equal(rateLimitWait(403, headers({ "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(now / 1000 + 120) }), "", now), 120_000);
  // Sin cabeceras, el mensaje lo delata.
  assert.equal(rateLimitWait(403, headers({}), "You have exceeded a secondary rate limit.", now), 60_000);
  // Un 403 corriente es falta de permiso; otros códigos no son pausas.
  assert.equal(rateLimitWait(403, headers({ "x-ratelimit-remaining": "4999" }), "Resource not accessible by personal access token", now), null);
  assert.equal(rateLimitWait(500, headers({ "retry-after": "30" }), "", now), null);
});

/**
 * Cliente con respuestas programadas y sin esperas reales.
 * @param {Array<Response | Error>} replies
 */
function scriptedClient(replies) {
  /** @type {number[]} */
  const sleeps = [];
  let calls = 0;
  const client = createGitHubClient({ owner: "JoelPasapera", repo: "Nua", token: "ghp_x", branch: "main" }, {
    fetcher: /** @type {typeof fetch} */ (async () => {
      const reply = replies[Math.min(calls, replies.length - 1)];
      calls += 1;
      if (reply instanceof Error) {
        throw reply;
      }
      return reply.clone();
    }),
    sleep: async (ms) => { sleeps.push(ms); },
    now: () => 0,
  });
  return { client, sleeps, calls: () => calls };
}

test("al ingresar la clave solo se culpa a la clave cuando el fallo es de la clave", () => {
  // GitHub responde 403 tanto por falta de permiso como por demasiadas peticiones.
  const pause = new GitHubError("GitHub pide una pausa por la cantidad de peticiones seguidas.", 403, 60_000);
  assert.match(friendlyError(pause), /pide una pausa/);
  assert.doesNotMatch(friendlyError(pause), /clave/);

  assert.match(friendlyError(new GitHubError("No hay conexión con GitHub. Revisa tu internet e inténtalo de nuevo.", 0)), /No hay conexión con GitHub/);
  assert.match(friendlyError(new GitHubError("GitHub respondió con un error (502): Bad Gateway", 502)), /no está respondiendo/);

  // Estos sí son de la clave.
  assert.match(friendlyError(new GitHubError("sin permiso", 403)), /no tiene permiso para cambiar la tienda/);
  assert.match(friendlyError(new GitHubError("no encontrado", 404)), /no tiene permiso para cambiar la tienda/);
  assert.match(friendlyError(new GitHubError("clave vencida", 401)), /No pudimos usar esa clave/);
  assert.match(friendlyError(new Error("cualquier otra cosa")), /No pudimos usar esa clave/);
});

test("el cliente de GitHub espera y reintenta cuando GitHub pide una pausa", async () => {
  const limited = new Response(JSON.stringify({ message: "You have exceeded a secondary rate limit." }), { status: 403, headers: { "retry-after": "2" } });
  const ok = new Response(JSON.stringify({ sha: "abc" }));
  const { client, sleeps, calls } = scriptedClient([limited, ok]);
  /** @type {number[]} */
  const notices = [];
  const result = await client.request("/git/blobs", { method: "POST", body: {}, onWait: (seconds) => notices.push(seconds) });
  assert.deepEqual(result, { sha: "abc" });
  assert.equal(calls(), 2);
  assert.deepEqual(notices, [2], "se avisa de la pausa para mostrarla");
  assert.ok(sleeps[0] >= 2000);
});

test("el cliente de GitHub reintenta cortes de red y errores 5xx, pero no una falta de permiso", async () => {
  // Al publicar (quien llama muestra el avance con onWait) se insiste varias veces.
  const flaky = scriptedClient([new TypeError("network"), new Response("{}", { status: 502 }), new Response(JSON.stringify({ ok: true }))]);
  assert.deepEqual(await flaky.client.request("", { onWait: () => {} }), { ok: true });
  assert.equal(flaky.calls(), 3);

  // Al abrir el panel nadie está mirando: un reintento rápido y, si GitHub pide pausa, no se espera.
  const quick = scriptedClient([new TypeError("network"), new TypeError("network"), new Response(JSON.stringify({ ok: true }))]);
  await assert.rejects(quick.client.request(""), (error) => error instanceof GitHubError && error.status === 0);
  assert.equal(quick.calls(), 2);
  const limitedRead = scriptedClient([new Response("{}", { status: 403, headers: { "retry-after": "5" } }), new Response("{}")]);
  await assert.rejects(limitedRead.client.request(""), (error) => (
    error instanceof GitHubError && /pide una pausa/.test(error.message) && error.status === 403 && error.retryAfterMs === 5000
  ));
  assert.deepEqual(limitedRead.sleeps, [], "sin esperas con la pantalla en blanco");

  const denied = scriptedClient([new Response(JSON.stringify({ message: "Resource not accessible by personal access token" }), { status: 403 })]);
  await assert.rejects(denied.client.request(""), (error) => (
    error instanceof GitHubError && error.status === 403 && error.retryAfterMs === null && /no tiene permiso/.test(error.message)
  ));
  assert.equal(denied.calls(), 1, "un error definitivo no se repite");

  // Una pausa demasiado larga no se espera: se explica cuándo volver.
  const long = scriptedClient([new Response("{}", { status: 403, headers: { "retry-after": "1800" } })]);
  await assert.rejects(long.client.request("", { onWait: () => {} }), (error) => error instanceof GitHubError && /30 minutos/.test(error.message));
  assert.equal(long.sleeps.length, 0);

  // Sin conexión de forma persistente: se rinde con un mensaje claro.
  const offline = scriptedClient([new TypeError("network")]);
  await assert.rejects(offline.client.request("", { onWait: () => {} }), (error) => error instanceof GitHubError && error.status === 0);
  assert.equal(offline.calls(), 4);
});

/* ---------------------- Publicaciones del mes ---------------------- */

test("el total de una lista pedida de uno en uno sale de la cabecera Link", () => {
  const link = '<https://api.github.com/repositories/1/commits?sha=main&since=2026-12-01&per_page=1&page=2>; rel="next", <https://api.github.com/repositories/1/commits?sha=main&since=2026-12-01&per_page=1&page=37>; rel="last"';
  assert.equal(totalFromLink(link, 1), 37);
  // Sin cabecera solo hay una página: el total es lo que trajo (ninguno o uno).
  assert.equal(totalFromLink(null, 0), 0);
  assert.equal(totalFromLink(null, 1), 1);
  // Una cabecera sin «last» (o que no se entiende) no se inventa un total.
  assert.equal(totalFromLink('<https://api.github.com/x?page=2>; rel="prev"', 1), 1);
  assert.equal(totalFromLink("", 0), 0);
});

test("el mes se cuenta en UTC, del día 1 al último", () => {
  assert.equal(monthStart(new Date("2026-12-01T09:19:00Z")).toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(monthStart(new Date("2026-11-30T23:59:59Z")).toISOString(), "2026-11-01T00:00:00.000Z");
  assert.equal(daysToNextMonth(new Date("2026-12-01T00:00:00Z")), 31);
  assert.equal(daysToNextMonth(new Date("2026-12-31T22:00:00Z")), 1);
  // Diciembre → enero cambia de año.
  assert.equal(daysToNextMonth(new Date("2026-12-30T12:00:00Z")), 2);
});

test("el contador avisa al acercarse al tope y al alcanzarlo", () => {
  const now = new Date("2026-12-20T12:00:00Z");
  assert.equal(MONTHLY_BUILDS, 500);
  assert.equal(budgetLevel(0), "ok");
  assert.equal(budgetLevel(399), "ok");
  assert.equal(budgetLevel(400), "near");
  assert.equal(budgetLevel(499), "near");
  assert.equal(budgetLevel(500), "over");
  assert.equal(budgetLevel(640), "over");

  assert.equal(budgetText(37, now), "Publicaciones este mes: 37 de 500.");
  assert.match(budgetText(412, now), /^Publicaciones este mes: 412 de 500\. Junta varios cambios en cada publicación: el contador vuelve a cero en 12 días\.$/);
  assert.match(budgetText(500, now), /Cloudflare puede dejar de actualizar la tienda hasta el mes que viene/);
  assert.match(budgetText(500, new Date("2026-12-31T12:00:00Z")), /mañana vuelve a cero/);
});

test("contar los commits del mes cuesta una sola petición pequeña", async () => {
  /** @type {string[]} */
  const urls = [];
  /** @param {Response} reply */
  const clientFor = (reply) => createGitHubClient({ owner: "JoelPasapera", repo: "Nua", token: "ghp_x", branch: "main" }, {
    fetcher: /** @type {typeof fetch} */ (async (input) => {
      urls.push(String(input));
      return reply;
    }),
    sleep: async () => {},
    now: () => 0,
  });

  const since = new Date("2026-12-01T00:00:00Z");
  const many = new Response(JSON.stringify([{ sha: "a" }]), { headers: { link: '<https://api.github.com/x?page=2>; rel="next", <https://api.github.com/x?page=39>; rel="last"' } });
  assert.equal(await clientFor(many).countCommitsSince(since), 39);
  assert.equal(urls.length, 1);
  const url = new URL(urls[0]);
  assert.equal(url.pathname, "/repos/JoelPasapera/Nua/commits");
  assert.deepEqual([url.searchParams.get("sha"), url.searchParams.get("since"), url.searchParams.get("per_page")], ["main", "2026-12-01T00:00:00.000Z", "1"]);

  assert.equal(await clientFor(new Response("[]")).countCommitsSince(since), 0);
  assert.equal(await clientFor(new Response(JSON.stringify([{ sha: "a" }]))).countCommitsSince(since), 1);
});
