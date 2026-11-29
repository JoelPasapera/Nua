// @ts-check

/**
 * @file Pruebas de la publicación en GitHub (partes puras, sin red).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { base64ToText, bytesToBase64, gitBlobSha } from "../js/admin/github/git-blob.js";
import { findOrphans, planPublish } from "../js/admin/github/publish-plan.js";

/**
 * sha que calcula el propio git para un contenido.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
function realGitSha(bytes) {
  return execFileSync("git", ["hash-object", "--stdin"], { input: bytes }).toString().trim();
}

test("gitBlobSha coincide con git hash-object", async () => {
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
