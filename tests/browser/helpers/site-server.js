// @ts-check

/**
 * @file Servidor de la tienda para las pruebas de navegador.
 * Responsabilidad única: servir los archivos del proyecto desde este equipo,
 * con las cabeceras de seguridad de `_headers`, pero con un catálogo y unos
 * datos de tienda de muestra (tests/browser/fixtures) en lugar de los reales.
 *
 * Así las pruebas no dependen de qué productos tenga hoy la tienda ni de sus
 * fotos, y no tocan nada: los pedidos y las estadísticas que la página envía
 * se responden aquí mismo y se anotan para que la prueba los pueda mirar.
 *
 * Solo para pruebas: nada de esto forma parte de la tienda.
 */

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** Raíz del proyecto (dos carpetas por encima de tests/browser/helpers). */
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const FIXTURES = fileURLToPath(new URL("../fixtures/", import.meta.url));

const CONTENT_TYPES = Object.freeze({
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
});

/** Páginas que Cloudflare sirve sin la extensión. */
const CLEAN_URLS = Object.freeze({
  "/": "index.html",
  "/admin": "admin.html",
  "/libro-de-reclamaciones": "libro-de-reclamaciones.html",
  "/privacidad": "privacidad.html",
});

/** Archivos que se sustituyen por los de muestra: todos los datos de la tienda. */
const FIXTURE_FILES = Object.freeze({
  "/data/catalogo.json": "catalogo.json",
  "/data/tienda.json": "tienda.json",
  // La cuenta de pedidos ya descontados del stock, vacía: una tienda recién estrenada.
  "/data/stock-pedidos.json": "stock-pedidos.json",
});

/**
 * Una regla de `_headers`: a qué rutas aplica y qué cabeceras pone.
 * @typedef {Object} HeaderRule
 * @property {string} prefix  Lo que va antes del «*» ("/" para todo, "/admin" para el panel).
 * @property {Array<[string, string]>} headers
 */

/**
 * Lee `_headers` (formato de Cloudflare Pages): una línea con la ruta y, debajo y
 * con sangría, sus cabeceras. Solo se usan patrones que terminan en «*».
 * @param {string} text
 * @returns {HeaderRule[]}
 */
export function parseHeadersFile(text) {
  /** @type {HeaderRule[]} */
  const rules = [];
  /** @type {HeaderRule | null} */
  let current = null;

  for (const line of text.split("\n")) {
    if (line.trim() === "" || line.trimStart().startsWith("#")) {
      continue;
    }
    const indented = line.startsWith(" ") || line.startsWith("\t");
    if (!indented) {
      current = { prefix: line.trim().replace(/\*$/, ""), headers: [] };
      rules.push(current);
      continue;
    }
    const cut = line.indexOf(":");
    if (current !== null && cut !== -1) {
      current.headers.push([line.slice(0, cut).trim(), line.slice(cut + 1).trim()]);
    }
  }
  return rules;
}

/**
 * Lo que la página envió al «servidor» durante la prueba.
 * @typedef {Object} ReceivedCall
 * @property {string} method
 * @property {string} path
 * @property {unknown} body  El cuerpo, ya leído como JSON (null si no lo era).
 */

/**
 * @typedef {Object} SiteServer
 * @property {string} origin        "http://127.0.0.1:PUERTO"
 * @property {ReceivedCall[]} calls  Peticiones a /api/… recibidas, en orden.
 * @property {() => Promise<void>} close
 */

/**
 * Arranca el servidor en un puerto libre.
 * @returns {Promise<SiteServer>}
 */
export async function startSiteServer() {
  const rules = parseHeadersFile(readFileSync(join(ROOT, "_headers"), "utf8"));
  /** @type {ReceivedCall[]} */
  const calls = [];

  /**
   * Cabeceras de seguridad que tocan a una ruta, como las pondría Cloudflare.
   * @param {string} pathname
   * @returns {Array<[string, string]>}
   */
  function securityHeaders(pathname) {
    /** @type {Array<[string, string]>} */
    const headers = [];
    for (const rule of rules) {
      if (pathname.startsWith(rule.prefix)) {
        headers.push(...rule.headers);
      }
    }
    return headers;
  }

  /**
   * Ruta en disco de lo que se pide, o null si no hay que servir ningún archivo.
   * @param {string} pathname
   * @returns {string | null}
   */
  function fileFor(pathname) {
    if (pathname in FIXTURE_FILES) {
      return join(FIXTURES, FIXTURE_FILES[/** @type {keyof typeof FIXTURE_FILES} */ (pathname)]);
    }
    // Cualquier foto de producto es la misma imagen de muestra: las pruebas no dependen de las fotos de la tienda.
    if (pathname.startsWith("/assets/productos/")) {
      return join(FIXTURES, "foto.webp");
    }
    // Las páginas de producto y de categoría las genera una función en Cloudflare; aquí basta la tienda.
    if (/^\/[pc]\/[^/]+\/?$/.test(pathname)) {
      return join(ROOT, "index.html");
    }
    if (pathname in CLEAN_URLS) {
      return join(ROOT, CLEAN_URLS[/** @type {keyof typeof CLEAN_URLS} */ (pathname)]);
    }
    // Nada fuera de la carpeta del proyecto, por rebuscada que venga la ruta.
    const target = normalize(join(ROOT, pathname));
    if (!target.startsWith(ROOT.endsWith(sep) ? ROOT : `${ROOT}${sep}`)) {
      return null;
    }
    return target;
  }

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    const pathname = decodeURIComponent(url.pathname);

    // El «servidor» de la tienda: se anota lo recibido y se responde lo justo para que la página siga.
    if (pathname.startsWith("/api/")) {
      /** @type {Buffer[]} */
      const chunks = [];
      for await (const chunk of request) {
        chunks.push(/** @type {Buffer} */ (chunk));
      }
      /** @type {unknown} */
      let body = null;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        // Sin cuerpo o no era JSON: se anota como null.
      }
      calls.push({ method: request.method ?? "GET", path: pathname, body });
      const created = request.method === "POST" && pathname === "/api/pedidos";
      response.writeHead(created ? 201 : 200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      response.end(JSON.stringify({ ok: true }));
      return;
    }

    const path = fileFor(pathname);
    /** @type {Buffer} */
    let content;
    try {
      if (path === null) {
        throw new Error("fuera del proyecto");
      }
      content = await readFile(path);
    } catch {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("No encontrado");
      return;
    }

    response.writeHead(200, [
      ["Content-Type", CONTENT_TYPES[/** @type {keyof typeof CONTENT_TYPES} */ (extname(/** @type {string} */ (path)))] ?? "application/octet-stream"],
      ["Cache-Control", "no-store"],
      ...securityHeaders(pathname),
    ]);
    response.end(content);
  });

  await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(undefined));
  });
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("El servidor de pruebas no consiguió un puerto.");
  }

  return {
    origin: `http://127.0.0.1:${address.port}`,
    calls,
    close: () => new Promise((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    }),
  };
}
