// @ts-check

/**
 * @file Qué pedidos ya se descontaron del stock.
 * Responsabilidad única: llevar la cuenta de los pedidos cuyas unidades ya se
 * restaron del stock y, comparándola con los pedidos registrados, calcular qué
 * falta descontar y qué hay que devolver.
 *
 * Cómo funciona. La cuenta es un archivo más de la tienda
 * (data/stock-pedidos.json) que se publica junto con el catálogo, en el mismo
 * guardado. Así el stock y la lista de pedidos ya descontados nunca se
 * contradicen: si el panel se cierra sin publicar, no se pierde nada, porque
 * la próxima vez se vuelve a calcular lo mismo a partir de lo publicado.
 * Cada pedido se descuenta una sola vez; si luego se cancela, se devuelve
 * exactamente lo que se le descontó.
 *
 * El archivo es público, como todo el sitio: por eso no guarda el código del
 * pedido sino una huella (no se puede deshacer), y nada del cliente.
 *
 * Funciones puras (salvo la huella, que usa la criptografía del navegador):
 * se prueban en Node.
 */

import { productIdOf, unitsByProduct } from "../../domain/order-items.js";

/** @typedef {import("../../types.js").Product} Product */
/** @typedef {import("../../domain/order-status.js").OrderStatus} OrderStatus */

/** Dónde se guarda la cuenta, junto al catálogo. */
export const STOCK_LEDGER_PATH = "data/stock-pedidos.json";

/**
 * Lo que se le descontó a un pedido.
 * @typedef {Object} AppliedOrder
 * @property {string} at                       Cuándo se descontó (fecha ISO).
 * @property {Array<[string, number]>} items   Unidades que de verdad se restaron, por producto: [id, unidades].
 */

/**
 * @typedef {Object} StockLedger
 * @property {Record<string, AppliedOrder>} applied  Pedidos ya descontados, por huella de su código.
 */

/**
 * Lo que hace falta saber de un pedido para cuadrar el stock.
 * @typedef {Object} OrderForStock
 * @property {string} key        Huella de su código (orderKey).
 * @property {string} reference  Su código, para nombrarlo en los avisos.
 * @property {string} createdAt  Fecha ISO.
 * @property {OrderStatus} status
 * @property {ReadonlyArray<{ id: string, title: string, quantity: number }>} items  id: "p001:lavanda".
 */

/**
 * Una línea de un movimiento de stock.
 * @typedef {Object} StockMoveLine
 * @property {string} name     Nombre del producto.
 * @property {number} units    Unidades que se restaron o se devolvieron.
 * @property {number} missing  Unidades que no se pudieron restar porque el catálogo no tenía tantas.
 */

/**
 * Lo que se hizo con un pedido.
 * @typedef {Object} StockMove
 * @property {string} reference
 * @property {"deducted" | "returned"} kind
 * @property {StockMoveLine[]} lines
 */

/**
 * @typedef {Object} StockReconciliation
 * @property {Product[]} products   Los mismos objetos si su stock no cambió.
 * @property {StockLedger} ledger   El mismo objeto si no cambió.
 * @property {StockMove[]} moves    Lo que se hizo, pedido por pedido.
 */

/** Cuenta vacía. */
/** @type {Readonly<StockLedger>} */
export const EMPTY_LEDGER = Object.freeze({ applied: Object.freeze({}) });

/** Estados en los que el pedido ya se lleva la mercadería: se descuenta. */
const TAKES_STOCK = new Set(["pagado", "entregado"]);

/**
 * Estados en los que el pedido ya no se la lleva: si se había descontado, se devuelve.
 * «revisar» no está en ninguna de las dos listas: es un pago que no cuadra y
 * el dueño aún no ha decidido, así que no se toca nada.
 */
const FREES_STOCK = new Set(["cancelado", "nuevo", "esperando_pago"]);

/** Pasado este tiempo, un pedido que ya no aparece entre los registrados se olvida. */
const FORGET_AFTER_MS = 180 * 24 * 60 * 60 * 1000;

/** Bytes de la huella que se guardan (16 caracteres): de sobra para no confundir dos pedidos. */
const KEY_BYTES = 8;

/**
 * Huella del código de un pedido: siempre la misma para el mismo código, y no
 * permite recuperar el código.
 * @param {string} reference
 * @returns {Promise<string>} 16 caracteres hexadecimales.
 */
export async function orderKey(reference) {
  const bytes = new TextEncoder().encode(`nua-stock:${reference}`);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  let key = "";
  for (const byte of digest.subarray(0, KEY_BYTES)) {
    key += byte.toString(16).padStart(2, "0");
  }
  return key;
}

/**
 * Lee la cuenta guardada; lo que esté mal formado se descarta.
 * @param {unknown} data  Contenido de data/stock-pedidos.json ya convertido de JSON.
 * @returns {StockLedger}
 */
export function parseLedger(data) {
  const record = typeof data === "object" && data !== null ? /** @type {Record<string, unknown>} */ (data) : {};
  const source = typeof record.applied === "object" && record.applied !== null ? /** @type {Record<string, unknown>} */ (record.applied) : {};

  /** @type {Record<string, AppliedOrder>} */
  const applied = {};
  for (const [key, value] of Object.entries(source)) {
    const entry = typeof value === "object" && value !== null ? /** @type {Record<string, unknown>} */ (value) : null;
    if (entry === null || typeof entry.at !== "string" || !Array.isArray(entry.items)) {
      continue;
    }
    /** @type {Array<[string, number]>} */
    const items = [];
    for (const item of entry.items) {
      const isPair = Array.isArray(item) && typeof item[0] === "string" && Number.isInteger(item[1]) && item[1] > 0;
      if (isPair) {
        items.push([item[0], item[1]]);
      }
    }
    applied[key] = { at: entry.at, items };
  }
  return { applied };
}

/**
 * Texto de data/stock-pedidos.json.
 * @param {StockLedger} ledger
 * @returns {string}
 */
export function serializeLedger(ledger) {
  return `${JSON.stringify(ledger, null, 1)}\n`;
}

/**
 * ¿Hay algo que guardar?
 * @param {StockLedger} ledger
 * @returns {boolean}
 */
export function hasAppliedOrders(ledger) {
  return Object.keys(ledger.applied).length > 0;
}

/**
 * Pone el stock de acuerdo con los pedidos: descuenta los pagados o entregados
 * que aún no se habían descontado y devuelve los que se descontaron y luego se
 * cancelaron o se reabrieron. Llamarla dos veces seguidas no cambia nada la segunda.
 * @param {readonly Product[]} products
 * @param {StockLedger} ledger
 * @param {readonly OrderForStock[]} orders  Los pedidos registrados en el servidor.
 * @param {{ since: string, now: Date }} options
 *   since: los pedidos anteriores a esa fecha no se descuentan (el stock de entonces lo llevaba el dueño a mano).
 * @returns {StockReconciliation}
 */
export function reconcileStock(products, ledger, orders, options) {
  /** @type {Map<string, number>} */
  const stockById = new Map(products.map((product) => [product.id, product.stock]));
  /** @type {Map<string, string>} */
  const nameById = new Map(products.map((product) => [product.id, product.name]));
  /** @type {Record<string, AppliedOrder>} */
  const applied = { ...ledger.applied };
  /** @type {StockMove[]} */
  const moves = [];
  let ledgerChanged = false;

  // Del más antiguo al más nuevo: si el stock no alcanza para todos, se lo lleva quien pidió antes.
  const oldestFirst = [...orders].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  for (const order of oldestFirst) {
    const entry = applied[order.key];

    if (TAKES_STOCK.has(order.status) && entry === undefined && order.createdAt >= options.since) {
      /** @type {Array<[string, number]>} */
      const taken = [];
      /** @type {StockMoveLine[]} */
      const lines = [];
      const titles = new Map(order.items.map((item) => [productIdOf(item.id), item.title]));
      for (const [productId, wanted] of unitsByProduct(order.items)) {
        const available = stockById.get(productId);
        if (available === undefined) {
          // El producto ya no está en el catálogo: no hay stock que tocar.
          lines.push({ name: titles.get(productId) ?? productId, units: 0, missing: wanted });
          continue;
        }
        const units = Math.min(available, wanted);
        stockById.set(productId, available - units);
        if (units > 0) {
          taken.push([productId, units]);
        }
        lines.push({ name: nameById.get(productId) ?? productId, units, missing: wanted - units });
      }
      applied[order.key] = { at: options.now.toISOString(), items: taken };
      moves.push({ reference: order.reference, kind: "deducted", lines });
      ledgerChanged = true;
    } else if (FREES_STOCK.has(order.status) && entry !== undefined) {
      /** @type {StockMoveLine[]} */
      const lines = [];
      for (const [productId, units] of entry.items) {
        const current = stockById.get(productId);
        if (current !== undefined) {
          stockById.set(productId, current + units);
          lines.push({ name: nameById.get(productId) ?? productId, units, missing: 0 });
        }
      }
      delete applied[order.key];
      moves.push({ reference: order.reference, kind: "returned", lines });
      ledgerChanged = true;
    }
  }

  // Se olvidan los pedidos muy antiguos que el servidor ya no lista: no pueden volver a cambiar.
  const listed = new Set(orders.map((order) => order.key));
  for (const [key, entry] of Object.entries(applied)) {
    const age = options.now.getTime() - Date.parse(entry.at);
    if (!listed.has(key) && age > FORGET_AFTER_MS) {
      delete applied[key];
      ledgerChanged = true;
    }
  }

  const stockChanged = products.some((product) => stockById.get(product.id) !== product.stock);
  return {
    products: stockChanged
      ? products.map((product) => {
        const stock = stockById.get(product.id) ?? product.stock;
        return stock === product.stock ? product : { ...product, stock };
      })
      : /** @type {Product[]} */ (products),
    ledger: ledgerChanged ? { applied } : ledger,
    moves,
  };
}

/**
 * Resume en una frase lo que se hizo, para avisar al dueño.
 * @param {readonly StockMove[]} moves
 * @returns {string} "" si no se hizo nada.
 */
export function describeStockMoves(moves) {
  if (moves.length === 0) {
    return "";
  }
  /** @param {readonly StockMove[]} list */
  const unitsIn = (list) => list.reduce((sum, move) => sum + move.lines.reduce((inner, line) => inner + line.units, 0), 0);
  /** @param {number} units */
  const unitsText = (units) => (units === 1 ? "1 unidad" : `${units} unidades`);
  /** @param {readonly StockMove[]} list */
  const references = (list) => list.map((move) => move.reference).join(", ");

  const deducted = moves.filter((move) => move.kind === "deducted");
  const returned = moves.filter((move) => move.kind === "returned");
  /** @type {string[]} */
  const parts = [];
  if (deducted.length > 0) {
    parts.push(`Stock descontado: ${unitsText(unitsIn(deducted))} (${references(deducted)}).`);
  }
  if (returned.length > 0) {
    parts.push(`Stock devuelto: ${unitsText(unitsIn(returned))} (${references(returned)}).`);
  }

  /** @type {Set<string>} */
  const short = new Set();
  for (const move of deducted) {
    for (const line of move.lines) {
      if (line.missing > 0) {
        short.add(line.name);
      }
    }
  }
  if (short.size > 0) {
    parts.push(`No había stock suficiente de ${[...short].map((name) => `«${name}»`).join(", ")}: revisa su cantidad.`);
  }
  return parts.join(" ");
}
