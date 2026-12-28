// @ts-check

/**
 * @file Pruebas de la tienda en un navegador de verdad.
 * Lo que solo se ve con la página en marcha: que arranca sin errores (ni de
 * JavaScript ni de la política de seguridad), que el camino de comprar
 * funciona de punta a punta y que «Mi lista» cabe en un teléfono pequeño.
 *
 * Usan un catálogo de muestra (tests/browser/fixtures), no el de la tienda.
 * Se pasan con: npm run test:navegador
 */

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";

import { SMALL_PHONE, skipWithoutChrome, startSession, storedCart } from "./helpers/session.js";

/** @typedef {import("./helpers/session.js").Session} Session */

/** La lista que se usa en varias pruebas: 6 jabones entre dos aromas (alcanzan el primer escalón del precio por mayor). */
const SOAPS = Object.freeze([
  { productId: "m001", variantId: "coco", qty: 4 },
  { productId: "m001", variantId: "menta", qty: 2 },
]);

describe("La tienda en el navegador", { skip: skipWithoutChrome() }, () => {
  /** @type {Session} */
  let session;

  before(async () => {
    session = await startSession();
  });

  after(async () => {
    await session.close();
  });

  test("arranca sin errores y enseña el catálogo: destacado delante, oculto fuera, agotado marcado", async () => {
    const page = await session.openStore("/");
    try {
      assert.equal(await page.text("[data-intro-heading]"), "Todo para el aseo, de muestra");
      const names = await page.texts("[data-product-grid] .product-card__link");
      assert.equal(names.length, 7, "siete productos a la vista: el oculto no existe para la tienda");
      assert.equal(names[0], "Jabón de muestra", "el destacado abre el catálogo");
      assert.equal(names.includes("Producto oculto"), false);

      // La tarjeta del destacado anuncia su precio por mayor; la del agotado lo dice.
      assert.equal(await page.text("[data-product-grid] .product-card .product-card__wholesale"), "6 o más: S/ 18.00 c/u");
      const badges = await page.texts("[data-product-grid] .product-card .badge");
      assert.ok(badges.includes("Agotado"), `insignias: ${badges.join(", ")}`);

      // Las fotos se ven (no quedó ninguna rota) y nada se sale de la pantalla.
      await page.waitFor('[...document.querySelectorAll("[data-product-grid] .product-card img")].every((image) => image.complete)', { what: "que carguen las fotos" });
      assert.equal(await page.count('[data-product-grid] .product-card img[data-broken="true"]'), 0);
      assert.equal(await page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth"), false);
      assert.deepEqual(page.errors, []);
    } finally {
      await page.close();
    }
  });

  test("en una fila de tarjetas el botón queda siempre en el mismo sitio: con oferta, con «Desde» y con precio por mayor", async () => {
    const page = await session.openStore("/", { width: 1440, height: 900 });
    try {
      await page.waitForSelector("[data-product-grid] .product-card");
      /** @type {Array<{ id: string, cardTop: number, buttonRight: number, buttonBottom: number, priceBottom: number, beforeBottom: number | null, priceRight: number, buttonLeft: number }>} */
      const cards = await page.evaluate(`[...document.querySelectorAll("[data-product-grid] .product-card")].map((card) => {
        const inner = card.querySelector(".product-card__inner").getBoundingClientRect();
        const button = card.querySelector(".product-card__add").getBoundingClientRect();
        const price = card.querySelector(".price__current").getBoundingClientRect();
        const before = card.querySelector(".price__before");
        return {
          id: card.dataset.productId,
          cardTop: Math.round(inner.top),
          buttonRight: Math.round(inner.right - button.right),
          buttonBottom: Math.round(inner.bottom - button.bottom),
          priceBottom: Math.round(inner.bottom - price.bottom),
          beforeBottom: before === null ? null : Math.round(before.getBoundingClientRect().bottom - price.top),
          priceRight: Math.round(price.right),
          buttonLeft: Math.round(button.left),
        };
      })`);

      // Las siete tarjetas de muestra; entre ellas, la del precio por mayor, la de oferta, la de «Desde» y la agotada.
      assert.equal(cards.length, 7);
      const firstRow = cards.filter((card) => card.cardTop === cards[0].cardTop);
      assert.ok(firstRow.length >= 3, `al menos tres tarjetas en la primera fila (hay ${firstRow.length})`);
      assert.ok(firstRow.some((card) => card.id === "m003"), "la tarjeta en oferta está en esa fila, junto a otras sin oferta");

      // El botón se mide contra su propia tarjeta: todas iguales, estén en la fila que estén.
      const [first] = cards;
      for (const card of cards) {
        assert.equal(card.buttonRight, first.buttonRight, `${card.id}: el botón, a la misma distancia del borde derecho`);
        assert.equal(card.buttonBottom, first.buttonBottom, `${card.id}: el botón, a la misma altura`);
        assert.ok(Math.abs(card.priceBottom - first.priceBottom) <= 1, `${card.id}: el precio de hoy, en el mismo renglón`);
        assert.ok(card.priceRight < card.buttonLeft, `${card.id}: el precio no pisa el botón`);
      }

      // En la de oferta, el precio anterior va encima del de hoy (no al lado, empujando el botón).
      const sale = cards.find((card) => card.id === "m003");
      assert.ok(sale !== undefined && sale.beforeBottom !== null && sale.beforeBottom <= 2, "el precio anterior queda encima del de hoy");
      assert.deepEqual(page.errors, []);
    } finally {
      await page.close();
    }
  });

  test("buscar filtra el catálogo y lo deja escrito en la dirección", async () => {
    const page = await session.openStore("/");
    try {
      await page.fill("[data-search-input]", "peine");
      await page.waitFor('document.querySelectorAll("[data-product-grid] .product-card").length === 1', { what: "un solo resultado" });
      assert.deepEqual(await page.texts("[data-product-grid] .product-card__link"), ["Peine de muestra"]);
      await page.waitFor('location.hash.includes("q=peine")', { what: "la búsqueda en la dirección" });
      assert.deepEqual(page.errors, []);
    } finally {
      await page.close();
    }
  });

  test("ficha con tipos: se marcan cantidades por tipo, se alcanza el precio por mayor y se añaden de una vez", async () => {
    const page = await session.openStore("/");
    try {
      await page.click('[data-product-grid] .product-card .product-card__add');
      await page.waitForSelector("dialog[open] .variant-order__row");
      assert.equal(await page.count("dialog[open] .variant-order__row"), 3);
      // (El texto de cada escalón sale pegado: la separación entre unidades y precio la pone el diseño, no un espacio.)
      assert.deepEqual(await page.texts("dialog[open] .wholesale__step"), ["6 o más unidadesS/ 18.00 c/u", "12 o más unidadesS/ 16.00 c/u"]);

      await page.fill("dialog[open] .variant-order__row:nth-child(1) .stepper__input", "4");
      await page.fill("dialog[open] .variant-order__row:nth-child(2) .stepper__input", "2");
      await page.waitFor('document.querySelector("dialog[open] .product-detail__add-bar button").textContent.includes("6 unidades")', { what: "el botón con las 6 unidades" });
      assert.equal(await page.text("dialog[open] .product-detail__add-bar button"), "Añadir 6 unidades · S/ 108.00");
      assert.equal(await page.text("dialog[open] .wholesale__hint"), "Con 6 unidades más, cada una te sale a S/ 16.00.");
      // El tipo agotado no admite cantidades.
      assert.equal(await page.count("dialog[open] .variant-order__row:nth-child(3) .stepper__input"), 0);

      await page.click("dialog[open] .product-detail__add-bar button");
      await page.waitFor(`(JSON.parse(localStorage.getItem("nua:v2:cart") ?? "[]")).length === 2`, { what: "las dos líneas en «Mi lista»" });
      assert.deepEqual(await storedCart(page), SOAPS);
      assert.deepEqual(page.errors, []);
    } finally {
      await page.close();
    }
  });

  test("«Mi lista» en un teléfono pequeño: precio por mayor aplicado, y el total y los botones de pedir a la vista", async () => {
    const page = await session.openStore("/", { ...SMALL_PHONE, cart: SOAPS });
    try {
      await page.click("[data-cart-open]");
      await page.waitForSelector("[data-cart-dialog][open] .cart-line");
      assert.equal(await page.count("[data-cart-dialog] .cart-line"), 2);
      assert.deepEqual(await page.texts("[data-cart-dialog] .cart-line__wholesale"), ["S/ 18.00 c/u por mayor", "S/ 18.00 c/u por mayor"]);
      assert.equal(await page.text("[data-cart-dialog] dd.summary__total"), "S/ 108.00");
      assert.deepEqual(await page.texts("[data-cart-dialog] .list-offers li"), ["Jabón de muestra: con 6 unidades más, cada una te sale a S/ 16.00."]);

      // El pie fijo (total, WhatsApp, Yape y privacidad) cabe entero, y queda sitio para ver al menos una línea.
      const layout = await page.evaluate(`(() => {
        const inView = (node) => { const box = node.getBoundingClientRect(); return box.top >= 0 && box.bottom <= innerHeight + 1 && box.left >= 0 && box.right <= innerWidth + 1; };
        const foot = document.querySelector("[data-cart-foot]");
        const body = document.querySelector("[data-cart-body]").getBoundingClientRect();
        const lines = [...document.querySelectorAll("[data-cart-dialog] .cart-line")].map((node) => node.getBoundingClientRect());
        return {
          footInView: [...foot.querySelectorAll(".summary, .list-actions > *, .list-privacy")].every(inView),
          buttons: [...foot.querySelectorAll(".list-actions > *")].map((node) => node.textContent.trim()),
          wholeLines: lines.filter((box) => box.top >= body.top - 1 && box.bottom <= body.bottom + 1).length,
          overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        };
      })()`);
      assert.deepEqual(layout.buttons, ["Enviar pedido por WhatsApp", "Pagar con Yape"]);
      assert.equal(layout.footInView, true, "el pie de «Mi lista» no cabe en un teléfono de 360 × 640");
      assert.ok(layout.wholeLines >= 1, "no se ve ninguna línea entera");
      assert.equal(layout.overflow, false);

      // El pedido por WhatsApp va al número de la tienda y lleva el total con el precio por mayor.
      const href = await page.evaluate('document.querySelector("[data-list-whatsapp]").href');
      assert.match(href, /51900000000/);
      assert.match(decodeURIComponent(href), /108\.00/);
      assert.deepEqual(page.errors, []);
    } finally {
      await page.close();
    }
  });

  test("enlace de lista: se copia desde «Mi lista» y quien lo abre la ve, la acepta y queda con la misma", async () => {
    const sender = await session.openStore("/", { cart: SOAPS });
    /** @type {string} */
    let link;
    try {
      await sender.click("[data-cart-open]");
      await sender.waitForSelector('[data-cart-dialog][open] [data-list-share="link"]');
      await sender.click('[data-list-share="link"]');
      await sender.waitFor("window.__copied.length === 1", { what: "el enlace copiado" });
      link = await sender.evaluate("window.__copied[0]");
      assert.equal(link, `${session.origin}/#/lista/m001.coco.4/m001.menta.2`);
      assert.deepEqual(sender.errors, []);
    } finally {
      await sender.close();
    }

    const receiver = await session.openStore(link.slice(session.origin.length));
    try {
      await receiver.waitForSelector("dialog[data-shared-list][open]");
      assert.equal(await receiver.text("dialog[data-shared-list] .shared-list__lead"), "Este enlace trae 1 producto (6 unidades), a precios de hoy.");
      assert.deepEqual(await receiver.texts("dialog[data-shared-list] .shared-list__line"), [
        "Jabón de muestraAroma: Coco4 × S/ 18.00S/ 72.00",
        "Jabón de muestraAroma: Menta2 × S/ 18.00S/ 36.00",
      ]);
      // Nada cambia hasta aceptar.
      assert.deepEqual(await storedCart(receiver), []);

      await receiver.click("dialog[data-shared-list] [data-shared-list-use]");
      await receiver.waitForSelector("[data-cart-dialog][open] .cart-line");
      assert.deepEqual(await storedCart(receiver), SOAPS);
      await receiver.waitFor('location.hash === "#/"', { what: "que la dirección deje de ser la del enlace" });
      assert.deepEqual(receiver.errors, []);
    } finally {
      await receiver.close();
    }
  });

  test("pestañas de la marca: desde la ficha se pasa a otra línea de la misma marca sin cerrarla, y la marca lleva a todo lo suyo", async () => {
    const page = await session.openStore("/#/producto/rizos-shampoo");
    try {
      await page.waitForSelector("dialog[open] .brand-lines");

      // Shampoo va antes que Acondicionador porque así están ordenadas las categorías; el rótulo es el nombre sin la marca.
      assert.equal(await page.text("dialog[open] .brand-lines__brand"), "Rizos");
      assert.deepEqual(await page.texts("dialog[open] .brand-lines__tab"), ["Shampoo", "Acondicionador"]);
      assert.equal(await page.text('dialog[open] .brand-lines__tab[aria-current="page"]'), "Shampoo");

      // Un clic en la otra pestaña cambia de ficha sin cerrar el diálogo.
      await page.click('dialog[open] .brand-lines__tab:not([aria-current="page"])');
      await page.waitFor('document.querySelector("#product-dialog-title")?.textContent === "Rizos Acondicionador"', { what: "la ficha del acondicionador" });
      assert.equal(await page.count("dialog[data-product-dialog][open]"), 1);
      assert.equal(await page.text('dialog[open] .brand-lines__tab[aria-current="page"]'), "Acondicionador");
      assert.equal(await page.evaluate("location.pathname + location.hash"), "/#/producto/rizos-acondicionador");

      // La marca lleva al catálogo con solo sus productos, y la página pasa a llamarse como ella.
      await page.click("dialog[open] .brand-lines__brand");
      await page.waitFor('document.querySelector("dialog[data-product-dialog]").open === false', { what: "que la ficha se cierre" });
      await page.waitFor('document.querySelectorAll("[data-product-grid] .product-card").length === 2', { what: "los dos productos de la marca" });
      assert.equal(await page.text("[data-intro-heading]"), "Rizos");
      assert.equal(await page.text("[data-intro-lead]"), "Rizos: 2 productos de shampoo y acondicionador. Desde S/ 12.00. Arma tu lista y pide por WhatsApp o paga con Yape.");
      assert.deepEqual((await page.texts("[data-product-grid] .product-card__link")).sort(), ["Rizos Acondicionador", "Rizos Shampoo"]);
      assert.ok((await page.evaluate("location.hash")).includes("marca=Rizos"), "el filtro de marca queda escrito en la dirección");
      assert.deepEqual(page.errors, []);
    } finally {
      await page.close();
    }
  });

  test("las pestañas de la marca caben en un teléfono: se desplazan de lado sin ensanchar la ficha, con la abierta a la vista", async () => {
    // «Muestra» tiene cinco productos con nombres largos: en 360 px no caben todos en una fila.
    const page = await session.openStore("/#/producto/esponja-de-muestra", SMALL_PHONE);
    try {
      await page.waitForSelector("dialog[open] .brand-lines");
      /** @type {{ tabs: number, scrolls: boolean, dialogOverflows: boolean, currentVisible: boolean, closeOverlapsTabs: boolean }} */
      const layout = await page.evaluate(`(() => {
        const dialog = document.querySelector("dialog[data-product-dialog]");
        const list = dialog.querySelector(".brand-lines__tabs");
        const box = list.getBoundingClientRect();
        const current = list.querySelector('[aria-current="page"]').getBoundingClientRect();
        const close = dialog.querySelector(".product-detail__close").getBoundingClientRect();
        return {
          tabs: list.querySelectorAll(".brand-lines__tab").length,
          scrolls: list.scrollWidth > list.clientWidth,
          dialogOverflows: dialog.scrollWidth > dialog.clientWidth,
          currentVisible: current.left >= box.left - 1 && current.right <= box.right + 1,
          closeOverlapsTabs: box.right > close.left && box.top < close.bottom && box.bottom > close.top,
        };
      })()`);
      assert.equal(layout.tabs, 5);
      assert.equal(layout.scrolls, true, "la fila de pestañas se desplaza de lado");
      assert.equal(layout.dialogOverflows, false, "la ficha no se ensancha");
      assert.equal(layout.currentVisible, true, "la pestaña abierta queda a la vista");
      assert.equal(layout.closeOverlapsTabs, false, "las pestañas no se meten bajo el botón de cerrar");
      assert.deepEqual(page.errors, []);
    } finally {
      await page.close();
    }
  });

  test("un producto oculto no tiene ficha, y uno agotado no se puede añadir", async () => {
    const hidden = await session.openStore("/#/producto/producto-oculto");
    try {
      assert.equal(await hidden.count("dialog[data-product-dialog][open]"), 0);
      assert.equal(await hidden.count("[data-product-grid] .product-card"), 7);
      assert.deepEqual(hidden.errors, []);
    } finally {
      await hidden.close();
    }

    const soldOut = await session.openStore("/#/producto/esponja-de-muestra");
    try {
      await soldOut.waitForSelector("dialog[data-product-dialog][open]");
      assert.equal(await soldOut.text("dialog[open] .stock-note"), "Agotado por ahora. Vuelve pronto.");
      const button = await soldOut.evaluate(`(() => {
        const node = [...document.querySelectorAll("dialog[open] button")].find((item) => item.textContent.trim() === "Agotado");
        return node === undefined ? null : node.disabled;
      })()`);
      assert.equal(button, true, "el botón de añadir debe decir «Agotado» y estar desactivado");
      assert.deepEqual(soldOut.errors, []);
    } finally {
      await soldOut.close();
    }
  });

  test("las páginas de lectura cargan sin errores: política de privacidad y Libro de Reclamaciones", async () => {
    for (const path of ["/privacidad", "/libro-de-reclamaciones"]) {
      const page = await session.openStore("/");
      try {
        await page.goto(`${session.origin}${path}`);
        await page.waitFor('document.querySelector("h1") !== null && document.querySelector("h1").textContent.trim() !== ""', { what: `el título de ${path}` });
        // Los datos del negocio salen de los datos de la tienda (de muestra).
        await page.waitFor('document.body.textContent.includes("Tienda de Muestra E.I.R.L.")', { what: `la razón social en ${path}` });
        assert.deepEqual(page.errors, [], path);
      } finally {
        await page.close();
      }
    }
  });
});
