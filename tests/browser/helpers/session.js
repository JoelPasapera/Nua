// @ts-check

/**
 * @file Lo común a las pruebas de navegador.
 * Responsabilidad única: arrancar Chrome y el servidor de pruebas una vez por
 * archivo de pruebas, y abrir la tienda o el panel ya listos para usarse.
 *
 * Solo para pruebas: nada de esto forma parte de la tienda.
 */

import { findChrome, launchChrome } from "./chrome.js";
import { startSiteServer } from "./site-server.js";

/** @typedef {import("./chrome.js").Page} Page */

/** Clave con la que la tienda guarda «Mi lista» en el navegador. */
export const CART_KEY = "nua:v2:cart";

/** Tamaño de un teléfono pequeño, de los que más cuesta que todo quepa. */
export const SMALL_PHONE = Object.freeze({ width: 360, height: 640 });

const CHROME_PATH = findChrome();

/**
 * Opción `skip` de node:test para las pruebas de navegador: se saltan si en
 * este equipo no hay Chrome. En la comprobación automática (NUA_REQUIRE_TOOLS=1)
 * que falte Chrome es un fallo, no un salto.
 * @returns {string | false}
 */
export function skipWithoutChrome() {
  if (CHROME_PATH !== null) {
    return false;
  }
  if (process.env.NUA_REQUIRE_TOOLS === "1") {
    throw new Error("No se encontró Chrome: la comprobación automática lo necesita (o indica su ruta en CHROME_BIN).");
  }
  return "no se encontró Chrome en este equipo (indica su ruta en CHROME_BIN)";
}

/**
 * Cómo abrir una página.
 * @typedef {Object} OpenOptions
 * @property {number} [width]
 * @property {number} [height]
 * @property {ReadonlyArray<{ productId: string, variantId: string, qty: number }>} [cart]  Lo que ya hay en «Mi lista» al empezar.
 * @property {boolean} [firstVisit]  Solo el panel: true para que se abra el tutorial de la primera vez.
 */

/**
 * @typedef {Object} Session
 * @property {string} origin
 * @property {import("./site-server.js").ReceivedCall[]} calls  Lo que las páginas enviaron a /api/….
 * @property {(path?: string, options?: OpenOptions) => Promise<Page>} openStore  Abre la tienda y espera a que esté en marcha.
 * @property {(options?: OpenOptions) => Promise<Page>} openPanel  Abre el panel y espera a que cargue el catálogo.
 * @property {() => Promise<void>} close
 */

/**
 * @returns {Promise<Session>}
 */
export async function startSession() {
  if (CHROME_PATH === null) {
    throw new Error("No se encontró Chrome.");
  }
  const site = await startSiteServer();
  const browser = await launchChrome(CHROME_PATH);

  return {
    origin: site.origin,
    calls: site.calls,

    async openStore(path = "/", options = {}) {
      const page = await browser.newPage(options);
      // El portapapeles de verdad pide permiso y foco: se sustituye por uno que anota lo copiado.
      let init = "window.__copied = []; navigator.clipboard.writeText = async (text) => { window.__copied.push(text); };";
      if (options.cart !== undefined) {
        // Solo en la primera carga: después manda lo que la propia tienda guarde.
        init += ` if (sessionStorage.getItem("sembrado") === null) { sessionStorage.setItem("sembrado", "1"); localStorage.setItem(${JSON.stringify(CART_KEY)}, ${JSON.stringify(JSON.stringify(options.cart))}); }`;
      }
      await page.addInitScript(init);
      await page.goto(`${site.origin}${path}`);
      await page.waitFor('document.documentElement.dataset.ready === "true"', { what: "que la tienda arranque" });
      return page;
    },

    async openPanel(options = {}) {
      const page = await browser.newPage(options);
      if (options.firstVisit !== true) {
        await page.addInitScript('localStorage.setItem("nua:admin:tour-done", "1");');
      }
      await page.goto(`${site.origin}/admin`);
      await page.waitFor("document.documentElement.dataset.ready !== undefined", { what: "que el panel cargue el catálogo" });
      return page;
    },

    async close() {
      await browser.close();
      await site.close();
    },
  };
}

/**
 * «Mi lista» tal como la tiene guardada la página.
 * @param {Page} page
 * @returns {Promise<Array<{ productId: string, variantId: string, qty: number }>>}
 */
export function storedCart(page) {
  return page.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(CART_KEY)}) ?? "[]")`);
}
