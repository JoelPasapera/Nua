// @ts-check

/**
 * @file Chrome sin interfaz, manejado por su protocolo de depuración.
 * Responsabilidad única: arrancar Chrome, abrir páginas aisladas y dejar que
 * una prueba las maneje (ir a una dirección, evaluar, pulsar, escribir),
 * anotando los errores que ocurran en ellas.
 *
 * Hecho desde cero, sin dependencias: Chrome expone un WebSocket (Chrome
 * DevTools Protocol) y Node trae un cliente de WebSocket. Con eso basta para
 * las comprobaciones que aquí se hacen; no pretende ser Playwright.
 *
 * Solo para pruebas: nada de esto forma parte de la tienda.
 */

import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Tiempo máximo para que Chrome arranque y anuncie su puerto de depuración. */
const LAUNCH_TIMEOUT_MS = 20000;

/** Tiempo máximo de una espera (`waitFor`) si la prueba no pide otro. */
const DEFAULT_WAIT_MS = 8000;

/** Cada cuánto se vuelve a mirar durante una espera. */
const POLL_MS = 50;

/** Intentos de borrar el perfil temporal de Chrome al cerrar, y espera entre ellos. */
const PROFILE_CLEANUP_ATTEMPTS = 20;
const PROFILE_CLEANUP_WAIT_MS = 150;

/** Dónde suele estar Chrome o Chromium en Linux, macOS y Windows. */
const CHROME_CANDIDATES = Object.freeze([
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/snap/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
]);

/** Teclas que las pruebas pulsan, con los códigos que espera el protocolo. */
const KEYS = Object.freeze({
  Escape: { code: "Escape", keyCode: 27 },
  Enter: { code: "Enter", keyCode: 13 },
  Tab: { code: "Tab", keyCode: 9 },
});

/**
 * Ruta de Chrome en este equipo: la de CHROME_BIN si se indicó, o la primera que exista.
 * @returns {string | null}  null si no se encuentra (las pruebas de navegador se saltan).
 */
export function findChrome() {
  const fromEnv = process.env.CHROME_BIN;
  if (typeof fromEnv === "string" && fromEnv !== "" && existsSync(fromEnv)) {
    return fromEnv;
  }
  for (const candidate of CHROME_CANDIDATES) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * @param {number} ms
 * @returns {Promise<void>}
 */
function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Conexión con Chrome: envía órdenes y reparte los avisos por sesión (una sesión por página).
 */
class Connection {
  /** @param {WebSocket} socket */
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    /** Órdenes enviadas que aún esperan respuesta. */
    /** @type {Map<number, { resolve: (value: any) => void, reject: (error: Error) => void, method: string }>} */
    this.pending = new Map();
    /** Quién escucha los avisos de cada sesión. */
    /** @type {Map<string, (method: string, params: any) => void>} */
    this.listeners = new Map();

    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      if (typeof message.id === "number") {
        const waiting = this.pending.get(message.id);
        if (waiting === undefined) {
          return;
        }
        this.pending.delete(message.id);
        if (message.error !== undefined) {
          waiting.reject(new Error(`${waiting.method}: ${message.error.message}`));
        } else {
          waiting.resolve(message.result);
        }
        return;
      }
      const listener = this.listeners.get(message.sessionId ?? "");
      if (listener !== undefined) {
        listener(message.method, message.params);
      }
    });

    socket.addEventListener("close", () => {
      for (const waiting of this.pending.values()) {
        waiting.reject(new Error(`${waiting.method}: Chrome cerró la conexión.`));
      }
      this.pending.clear();
    });
  }

  /**
   * @param {string} method
   * @param {Record<string, unknown>} [params]
   * @param {string} [sessionId]  La página a la que va la orden; sin ella, al navegador.
   * @returns {Promise<any>}
   */
  send(method, params = {}, sessionId) {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      this.socket.send(JSON.stringify(sessionId === undefined ? { id, method, params } : { id, method, params, sessionId }));
    });
  }
}

/**
 * Una página abierta en su propio contexto (sin compartir nada con las demás).
 */
export class Page {
  /**
   * @param {Connection} connection
   * @param {string} sessionId
   * @param {string} targetId
   * @param {string} contextId
   */
  constructor(connection, sessionId, targetId, contextId) {
    this.connection = connection;
    this.sessionId = sessionId;
    this.targetId = targetId;
    this.contextId = contextId;
    /** Excepciones sin atrapar, errores escritos en la consola y avisos de seguridad (CSP) de la página. */
    /** @type {string[]} */
    this.errors = [];
    /** Quien espera el fin de una carga. */
    /** @type {Array<() => void>} */
    this.loadWaiters = [];

    connection.listeners.set(sessionId, (method, params) => {
      if (method === "Page.loadEventFired") {
        for (const done of this.loadWaiters.splice(0)) {
          done();
        }
      } else if (method === "Runtime.exceptionThrown") {
        const details = params.exceptionDetails;
        this.errors.push(`excepción: ${details.exception?.description ?? details.text}`);
      } else if (method === "Runtime.consoleAPICalled" && params.type === "error") {
        const text = params.args.map((/** @type {any} */ arg) => arg.value ?? arg.description ?? "").join(" ");
        this.errors.push(`consola: ${text}`);
      } else if (method === "Log.entryAdded" && params.entry.level === "error") {
        this.errors.push(`${params.entry.source}: ${params.entry.text}${params.entry.url ? ` (${params.entry.url})` : ""}`);
      }
    });
  }

  /**
   * @param {string} method
   * @param {Record<string, unknown>} [params]
   * @returns {Promise<any>}
   */
  send(method, params = {}) {
    return this.connection.send(method, params, this.sessionId);
  }

  /**
   * Tamaño de la ventana, en píxeles CSS.
   * @param {number} width
   * @param {number} height
   * @returns {Promise<void>}
   */
  async setViewport(width, height) {
    await this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  }

  /**
   * Código que se ejecuta en cada documento antes que los scripts de la página.
   * @param {string} source
   * @returns {Promise<void>}
   */
  async addInitScript(source) {
    await this.send("Page.addScriptToEvaluateOnNewDocument", { source });
  }

  /**
   * Va a una dirección y espera a que termine de cargar. Un cambio de «#…»
   * dentro del mismo documento no recarga: ahí no hay nada que esperar.
   * @param {string} url
   * @returns {Promise<void>}
   */
  async goto(url) {
    /** @type {Promise<void>} */
    const loaded = new Promise((resolve) => {
      this.loadWaiters.push(resolve);
    });
    const result = await this.send("Page.navigate", { url });
    if (result.errorText !== undefined) {
      throw new Error(`No se pudo abrir ${url}: ${result.errorText}`);
    }
    if (result.loaderId === undefined) {
      this.loadWaiters.length = 0;
      return;
    }
    await loaded;
  }

  /**
   * Evalúa una expresión en la página y devuelve su valor (si es una promesa, su resultado).
   * @param {string} expression
   * @returns {Promise<any>}
   */
  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (result.exceptionDetails !== undefined) {
      const details = result.exceptionDetails;
      throw new Error(`Falló en la página: ${details.exception?.description ?? details.text}`);
    }
    return result.result.value;
  }

  /**
   * Espera a que una expresión dé un valor verdadero y lo devuelve.
   * @param {string} expression
   * @param {{ timeoutMs?: number, what?: string }} [options]  `what`: qué se esperaba, para el mensaje de error.
   * @returns {Promise<any>}
   */
  async waitFor(expression, options = {}) {
    const deadline = Date.now() + (options.timeoutMs ?? DEFAULT_WAIT_MS);
    for (;;) {
      const value = await this.evaluate(expression);
      if (value) {
        return value;
      }
      if (Date.now() > deadline) {
        const errors = this.errors.length === 0 ? "" : `\nErrores de la página:\n  ${this.errors.join("\n  ")}`;
        throw new Error(`Se agotó la espera de: ${options.what ?? expression}${errors}`);
      }
      await sleep(POLL_MS);
    }
  }

  /**
   * Espera a que exista un elemento que cumpla el selector.
   * @param {string} selector
   * @param {{ timeoutMs?: number }} [options]
   * @returns {Promise<void>}
   */
  async waitForSelector(selector, options = {}) {
    await this.waitFor(`document.querySelector(${JSON.stringify(selector)}) !== null`, { ...options, what: `el elemento ${selector}` });
  }

  /**
   * Pulsa con el ratón en el centro de un elemento, como lo haría una persona:
   * si otro elemento lo tapa, el clic le llega a ese.
   * @param {string} selector
   * @returns {Promise<void>}
   */
  async click(selector) {
    await this.waitForSelector(selector);
    const point = await this.evaluate(`(() => {
      const node = document.querySelector(${JSON.stringify(selector)});
      node.scrollIntoView({ block: "center", inline: "center" });
      const box = node.getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    })()`);
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
    await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", clickCount: 1 });
    await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", clickCount: 1 });
  }

  /**
   * Escribe un valor en un campo, avisando a la página como cuando se teclea.
   * @param {string} selector
   * @param {string} value
   * @returns {Promise<void>}
   */
  async fill(selector, value) {
    await this.waitForSelector(selector);
    await this.evaluate(`(() => {
      const node = document.querySelector(${JSON.stringify(selector)});
      node.focus();
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(node), "value").set;
      setter.call(node, ${JSON.stringify(value)});
      node.dispatchEvent(new Event("input", { bubbles: true }));
      node.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
  }

  /**
   * Pulsa una tecla.
   * @param {keyof typeof KEYS} key
   * @returns {Promise<void>}
   */
  async press(key) {
    const { code, keyCode } = KEYS[key];
    await this.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: keyCode });
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: keyCode });
  }

  /**
   * El texto de un elemento, con los espacios normalizados.
   * @param {string} selector
   * @returns {Promise<string>}
   */
  async text(selector) {
    await this.waitForSelector(selector);
    return this.evaluate(`document.querySelector(${JSON.stringify(selector)}).textContent.replace(/\\u00a0/g, " ").replace(/\\s+/g, " ").trim()`);
  }

  /**
   * Los textos de todos los elementos que cumplen el selector.
   * @param {string} selector
   * @returns {Promise<string[]>}
   */
  texts(selector) {
    return this.evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].map((node) => node.textContent.replace(/\\u00a0/g, " ").replace(/\\s+/g, " ").trim())`);
  }

  /**
   * Cuántos elementos cumplen el selector.
   * @param {string} selector
   * @returns {Promise<number>}
   */
  count(selector) {
    return this.evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
  }

  /**
   * Cierra la página y borra todo lo que guardó (su contexto).
   * @returns {Promise<void>}
   */
  async close() {
    this.connection.listeners.delete(this.sessionId);
    await this.connection.send("Target.disposeBrowserContext", { browserContextId: this.contextId });
  }
}

/**
 * Chrome en marcha.
 * @typedef {Object} Browser
 * @property {(options?: { width?: number, height?: number }) => Promise<Page>} newPage
 *   Abre una página en un contexto nuevo: no comparte lista, favoritos ni claves con ninguna otra.
 * @property {() => Promise<void>} close
 */

/**
 * Arranca Chrome sin interfaz.
 * @param {string} chromePath
 * @returns {Promise<Browser>}
 */
export async function launchChrome(chromePath) {
  const profile = mkdtempSync(join(tmpdir(), "nua-chrome-"));
  const child = spawn(chromePath, [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-background-networking",
    "--disable-sync",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    // Sin el aislamiento del sistema: en contenedores y en la comprobación automática no está disponible.
    // Solo se abren páginas de este mismo proyecto, servidas desde este equipo.
    "--no-sandbox",
    "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });

  /** @type {string} */
  const endpoint = await new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => reject(new Error(`Chrome no arrancó en ${LAUNCH_TIMEOUT_MS / 1000} s.\n${output}`)), LAUNCH_TIMEOUT_MS);
    child.stderr.on("data", (chunk) => {
      output += String(chunk);
      const match = /DevTools listening on (ws:\/\/\S+)/.exec(output);
      if (match !== null) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome terminó al arrancar (código ${code}).\n${output}`));
    });
  });

  const socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", () => resolve(undefined), { once: true });
    socket.addEventListener("error", () => reject(new Error("No se pudo conectar con Chrome.")), { once: true });
  });
  const connection = new Connection(socket);

  return {
    async newPage(options = {}) {
      const { browserContextId } = await connection.send("Target.createBrowserContext");
      const { targetId } = await connection.send("Target.createTarget", { url: "about:blank", browserContextId });
      const { sessionId } = await connection.send("Target.attachToTarget", { targetId, flatten: true });
      const page = new Page(connection, sessionId, targetId, browserContextId);
      await page.send("Page.enable");
      await page.send("Runtime.enable");
      await page.send("Log.enable");
      await page.setViewport(options.width ?? 1280, options.height ?? 900);
      // Sin animaciones (como quien pide «reducir movimiento»): las pruebas miden posiciones y pulsan
      // en ellas, y a mitad de una animación de entrada un cajón todavía no está en su sitio.
      await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
      // Sin service worker: la recarga con la que se pone al día se cruzaría con la prueba.
      await page.addInitScript("delete Navigator.prototype.serviceWorker;");
      return page;
    },

    async close() {
      socket.close();
      /** @type {Promise<void>} */
      const exited = new Promise((resolve) => {
        child.once("exit", () => resolve());
      });
      child.kill();
      await exited;
      // El perfil temporal se borra cuando Chrome suelta sus archivos; sus procesos auxiliares
      // tardan un momento en terminar. Si aun así no se puede, queda en la carpeta temporal del sistema.
      for (let attempt = 0; attempt < PROFILE_CLEANUP_ATTEMPTS; attempt += 1) {
        try {
          rmSync(profile, { recursive: true, force: true });
          return;
        } catch {
          await sleep(PROFILE_CLEANUP_WAIT_MS);
        }
      }
    },
  };
}
