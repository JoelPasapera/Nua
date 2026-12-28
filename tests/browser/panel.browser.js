// @ts-check

/**
 * @file Pruebas del panel en un navegador de verdad.
 * Que el panel arranca sin errores con el catálogo (incluidos los productos
 * ocultos), que editar un producto se refleja al momento, que los avisos del
 * precio por mayor y de los datos de la tienda funcionan y que el catálogo en
 * PDF se genera con los tipos de cada producto.
 *
 * No publican nada: sin clave de GitHub, el panel lee el catálogo del propio
 * sitio (el de muestra, tests/browser/fixtures) y no habla con GitHub.
 * Se pasan con: npm run test:navegador
 */

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";

import { skipWithoutChrome, startSession } from "./helpers/session.js";

/** @typedef {import("./helpers/session.js").Session} Session */

/**
 * Selector de la fila de un producto en la lista del panel.
 * @param {string} productId
 * @returns {string}
 */
function row(productId) {
  return `[data-product-list] [data-product-id="${productId}"]`;
}

describe("El panel en el navegador", { skip: skipWithoutChrome() }, () => {
  /** @type {Session} */
  let session;

  before(async () => {
    session = await startSession();
  });

  after(async () => {
    await session.close();
  });

  test("arranca sin errores con todo el catálogo, también lo oculto, y sin cambios pendientes", async () => {
    const page = await session.openPanel();
    try {
      assert.equal(await page.text("[data-list-count]"), "8 productos");
      assert.equal(await page.text("[data-save-status]"), "Sin cambios");
      // Las notas de la lista dicen de un vistazo qué tiene cada producto.
      const featured = await page.text(`${row("m001")} .admin-item__meta`);
      assert.match(featured, /Destacado/);
      assert.match(featured, /Por mayor/);
      assert.match(await page.text(`${row("m006")} .admin-item__meta`), /Oculto/);
      assert.match(await page.text(`${row("m005")} .admin-item__meta`), /Agotado/i);
      assert.equal(await page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth"), false);
      assert.deepEqual(page.errors, []);
      // Sin clave de GitHub, el panel no pide pedidos ni reclamos al servidor.
      assert.deepEqual(session.calls.filter((call) => call.path.startsWith("/api/pedidos") || call.path.startsWith("/api/reclamos")), []);
    } finally {
      await page.close();
    }
  });

  test("editar un producto deja cambios sin publicar, y el precio por mayor mal escrito se avisa al momento", async () => {
    const page = await session.openPanel();
    try {
      await page.click(row("m002"));
      await page.waitFor('document.querySelector("#f-name") !== null && document.querySelector("#f-name").value === "Peine de muestra"', { what: "el formulario del peine" });
      await page.fill("#f-price", "6.50");
      await page.waitFor('document.querySelector("[data-save-status]").textContent.trim() === "Cambios sin publicar"', { what: "el aviso de cambios sin publicar" });
      assert.match(await page.text(`${row("m002")} .admin-item__meta`), /S\/ 6\.50/);

      // Un escalón más caro que el precio normal no vale; corregido, el panel dice cómo quedará en la tienda.
      await page.click(".wholesale-editor button.link-button");
      await page.fill(".wholesale-row .wholesale-row__qty", "3");
      await page.fill(".wholesale-row .wholesale-row__price", "7");
      await page.waitFor('document.querySelector(".wholesale-editor__note").dataset.state === "problem"', { what: "el aviso del precio por mayor" });
      assert.equal(await page.text(".wholesale-editor__note"), "Precio por mayor: debe ser menor que el precio normal del producto.");
      await page.fill(".wholesale-row .wholesale-row__price", "5");
      await page.waitFor('document.querySelector(".wholesale-editor__note").dataset.state === "ok"', { what: "el precio por mayor aceptado" });
      assert.equal(await page.text(".wholesale-editor__note"), "En la tienda: llevando 3 o más, S/ 5.00 c/u.");
      assert.match(await page.text(`${row("m002")} .admin-item__meta`), /Por mayor/);
      assert.deepEqual(page.errors, []);
    } finally {
      await page.close();
    }
  });

  test("«Datos de la tienda» trae la portada y el máximo por producto, y no acepta un máximo de cero", async () => {
    const page = await session.openPanel();
    try {
      await page.click("[data-store-settings]");
      await page.waitForSelector("dialog[open] #set-max-per-line");
      assert.equal(await page.evaluate('document.querySelector("#set-max-per-line").value'), "48");
      assert.equal(await page.evaluate('document.querySelector("#set-home-heading").value'), "Todo para el aseo,");

      await page.fill("#set-max-per-line", "0");
      await page.click('dialog[open] button[value="ok"]');
      assert.equal(await page.count("dialog[open] #set-max-per-line"), 1, "con un máximo de 0 el diálogo no debe cerrarse");

      await page.fill("#set-max-per-line", "60");
      await page.click('dialog[open] button[value="ok"]');
      await page.waitFor('document.querySelector("dialog[open] #set-max-per-line") === null', { what: "que el diálogo se cierre" });
      await page.waitFor('document.querySelector("[data-save-status]").textContent.trim() === "Cambios sin publicar"', { what: "el aviso de cambios sin publicar" });
      assert.deepEqual(page.errors, []);
    } finally {
      await page.close();
    }
  });

  test("el catálogo en PDF se genera con los tipos de cada producto al lado, cada uno con su foto", async () => {
    const page = await session.openPanel();
    try {
      // La descarga se anota en lugar de guardarse, para poder mirar el archivo; y se anota
      // qué fotos pide el panel, para saber que dibujó cada tipo con la suya.
      await page.evaluate(`(() => {
        window.__downloads = [];
        const realClick = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function () {
          if (this.download === "") {
            realClick.call(this);
            return;
          }
          window.__downloads.push({ name: this.download, href: this.href });
        };

        window.__fetched = [];
        const realFetch = window.fetch;
        window.fetch = (input, init) => {
          const address = typeof input === "string" ? input : (input instanceof URL ? input.href : input.url);
          window.__fetched.push(new URL(address, location.href).pathname);
          return realFetch(input, init);
        };
      })()`);

      await page.click("[data-catalog-export]");
      await page.waitForSelector('dialog[open] input[name="showTypes"]');
      assert.equal(await page.evaluate(`document.querySelector('dialog[open] input[name="showTypes"]').checked`), true, "los tipos se enseñan sin tener que pedirlo");

      await page.click('dialog[open] button[type="submit"]');
      await page.waitFor("window.__downloads.length === 1", { what: "que el catálogo se genere" });
      // Entran los seis productos que se pueden pedir (ni el oculto ni el agotado).
      assert.match(await page.text('dialog[open] p[role="status"]'), /^Listo: 6 productos en \d+ páginas?\.$/);

      // Lo descargado es un PDF de verdad, con su nombre de catálogo.
      const file = await page.evaluate(`fetch(window.__downloads[0].href)
        .then((response) => response.arrayBuffer())
        .then((buffer) => ({ head: String.fromCharCode(...new Uint8Array(buffer).slice(0, 5)), size: buffer.byteLength }))`);
      assert.equal(file.head, "%PDF-");
      assert.ok(file.size > 10000, `el PDF pesa ${file.size} bytes`);
      assert.match(await page.evaluate("window.__downloads[0].name"), /^catalogo-nua-\d{4}-\d{2}-\d{2}\.pdf$/);

      // El jabón tiene dos aromas con foto propia y a la venta: se pidieron las dos para dibujarlos.
      const fetched = await page.evaluate("window.__fetched");
      assert.ok(fetched.includes("/assets/productos/jabon-de-muestra/coco-min.webp"), "falta la foto del aroma Coco");
      assert.ok(fetched.includes("/assets/productos/jabon-de-muestra/menta-min.webp"), "falta la foto del aroma Menta");
      assert.deepEqual(page.errors, []);
    } finally {
      await page.close();
    }
  });

  test("la primera vez se abre el tutorial, y Escape lo cierra y lo deja anotado", async () => {
    const page = await session.openPanel({ firstVisit: true });
    try {
      await page.waitForSelector("dialog.tour[open] .tour__title");
      assert.equal(await page.text("dialog.tour[open] .tour__title"), "Bienvenido al panel de Núa");
      await page.press("Escape");
      await page.waitFor('document.querySelector("dialog.tour[open]") === null', { what: "que el tutorial se cierre" });
      assert.equal(await page.evaluate('localStorage.getItem("nua:admin:tour-done") !== null'), true);
      assert.deepEqual(page.errors, []);
    } finally {
      await page.close();
    }
  });
});
