// @ts-check

/**
 * @file Lógica de los pedidos en el servidor.
 * Responsabilidad única: registrar pedidos (por WhatsApp, Yape o Mercado Pago)
 * con precios calculados aquí, conciliar los pagos de Mercado Pago con su
 * pedido y dejar que el panel liste los pedidos y cambie su estado. Las
 * funciones de functions/api/pedidos y functions/api/pago solo llaman aquí.
 */

import { OrderError, newOrderReference, priceOrder, readRequestedLines } from "../checkout.js";
import { getPayment } from "../mercadopago.js";
import { fail, json, readSmallJson } from "../http.js";
import { clientKey } from "../db.js";
import { requireAdmin } from "../admin-auth.js";
import { loadMaxPerLine } from "../site-assets.js";
import { countRecentOrders, forgetOldPayers, getOrder, insertOrder, listOrders, recordPayment, updateStatus } from "./order-db.js";
import { reconcile } from "./reconcile.js";
import { isOrderReference } from "../../js/domain/order-reference.js";
import { canTransition, isOrderStatus } from "../../js/domain/order-status.js";

/** @typedef {import("../db.js").D1Database} D1Database */
/** @typedef {import("./order-db.js").StoredOrder} StoredOrder */
/** @typedef {import("../checkout.js").PricedOrder} PricedOrder */
/** @typedef {import("../mercadopago.js").PaymentSummary} PaymentSummary */

/**
 * @typedef {import("../site-assets.js").AssetsEnv & {
 *   MP_ACCESS_TOKEN?: string,
 *   MP_API_URL?: string,
 *   TIENDA_DB?: D1Database,
 *   GITHUB_API_URL?: string,
 * }} OrderEnv
 */

/** Pedidos por WhatsApp o Yape por persona (IP) cada hora. */
const MAX_ORDERS_PER_HOUR = 30;

/** Tamaño máximo del cuerpo. */
export const MAX_BODY_BYTES = 32 * 1024;

/** Longitud máxima del aviso que se guarda con un pedido. */
const MAX_PROBLEM_LENGTH = 500;

/** Pedidos que recibe el panel en cada página (GET /api/pedidos). */
export const ORDERS_PAGE_SIZE = 500;

/** Separa el instante y el código en la marca de página ("2026-12-10T22:06:31.120Z~NUA-ABC234"). */
const CURSOR_SEPARATOR = "~";

/** Un instante tal como lo guarda la base: ISO en UTC. */
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

/**
 * Marca para pedir la página que sigue a un pedido.
 * @param {StoredOrder} order  El último de la página.
 * @returns {string}
 */
export function orderCursorOf(order) {
  return `${order.createdAt}${CURSOR_SEPARATOR}${order.reference}`;
}

/**
 * Lee la marca de página que envía el panel.
 * @param {string} raw
 * @returns {import("./order-db.js").OrderCursor | null}  null si no tiene la forma esperada.
 */
function readOrderCursor(raw) {
  const cut = raw.indexOf(CURSOR_SEPARATOR);
  if (cut === -1) {
    return null;
  }
  const createdAt = raw.slice(0, cut);
  const reference = raw.slice(cut + CURSOR_SEPARATOR.length);
  if (!ISO_INSTANT.test(createdAt) || !isOrderReference(reference)) {
    return null;
  }
  return { createdAt, reference };
}

/**
 * Pone precio a una lista con el catálogo publicado (la única fuente de precios).
 * @param {OrderEnv} env
 * @param {string} origin
 * @param {unknown} body  { lines: [...] }
 * @param {import("../checkout.js").PriceOptions} [options]
 * @returns {Promise<PricedOrder>}
 */
export async function priceFromCatalog(env, origin, body, options) {
  const lines = readRequestedLines(body);
  // El catálogo y el máximo por línea se piden a la vez; los dos salen del propio sitio publicado.
  const [catalogResponse, maxPerLine] = await Promise.all([
    env.ASSETS.fetch(new URL("/data/catalogo.json", origin)),
    loadMaxPerLine(env, origin),
  ]);
  if (!catalogResponse.ok) {
    throw new Error("No se pudo leer el catálogo publicado.");
  }
  return priceOrder(await catalogResponse.json(), lines, new Date(), { ...options, maxPerLine });
}

/**
 * ¿Los mismos productos, en las mismas cantidades y a los mismos precios? (sin importar el orden)
 * @param {readonly import("../checkout.js").ChargeItem[]} a
 * @param {readonly import("../checkout.js").ChargeItem[]} b
 * @returns {boolean}
 */
export function sameItems(a, b) {
  if (a.length !== b.length) {
    return false;
  }
  const byId = new Map(a.map((item) => [item.id, item]));
  return b.every((item) => {
    const other = byId.get(item.id);
    return other !== undefined && other.quantity === item.quantity && other.unitCents === item.unitCents;
  });
}

/**
 * ¿Puede este cliente abrir otro pedido ahora? (límite por persona y hora)
 * Sin base de datos no hay registro que contar: se permite.
 * @param {Request} request
 * @param {OrderEnv} env
 * @param {Date} now
 * @returns {Promise<boolean>}
 */
export async function withinOrderLimit(request, env, now) {
  const db = env.TIENDA_DB;
  if (db === undefined) {
    return true;
  }
  const key = await clientKey(request, now, "pedidos");
  return await countRecentOrders(db, key, new Date(now.getTime() - 60 * 60 * 1000)) < MAX_ORDERS_PER_HOUR;
}

/**
 * Código con el que se cobra una lista en línea.
 *
 * La tienda propone el código de la lista (el mismo que va en el mensaje de
 * WhatsApp). Se usa si aún no hay pedido con él, o si lo hay sin pagar y con
 * los mismos productos y precios: así el pedido enviado por WhatsApp y su
 * cobro en línea son uno solo en el panel. Si ese código ya es de un pedido
 * pagado, entregado, cancelado o distinto, el cobro abre un pedido nuevo.
 * @param {OrderEnv} env
 * @param {unknown} proposed  Lo que envió la tienda (puede no ser un código).
 * @param {PricedOrder} priced
 * @returns {Promise<string>}
 */
export async function chooseCheckoutReference(env, proposed, priced) {
  if (!isOrderReference(proposed)) {
    return newOrderReference();
  }
  if (env.TIENDA_DB === undefined) {
    return proposed;
  }
  const existing = await getOrder(env.TIENDA_DB, proposed);
  if (existing === null) {
    return proposed;
  }
  const open = existing.status === "nuevo" || existing.status === "esperando_pago";
  return open && sameItems(existing.items, priced.items) ? proposed : newOrderReference();
}

/**
 * POST /api/pedidos: registra un pedido que el cliente envía por WhatsApp
 * (con o sin Yape). El código lo genera la tienda y va en el mensaje.
 * @param {Request} request
 * @param {OrderEnv} env
 * @returns {Promise<Response>}
 */
export async function registerOrder(request, env) {
  const db = env.TIENDA_DB;
  if (db === undefined) {
    return fail("El registro de pedidos no está activado.", 503);
  }
  const body = await readSmallJson(request, MAX_BODY_BYTES);
  const record = typeof body === "object" && body !== null ? /** @type {Record<string, unknown>} */ (body) : {};
  if (!isOrderReference(record.reference)) {
    return fail("Código de pedido no válido.", 400);
  }
  const channel = record.channel === "yape" ? "yape" : "whatsapp";
  const payerName = typeof record.payerName === "string" ? record.payerName.trim().replace(/\s+/g, " ").slice(0, 80) : "";

  const now = new Date();
  if (!(await withinOrderLimit(request, env, now))) {
    return fail("Demasiados pedidos seguidos. Inténtalo más tarde.", 429);
  }

  try {
    const origin = new URL(request.url).origin;
    // Tolerante: el mensaje de WhatsApp ya salió, así que el pedido se anota aunque
    // la lista no cuadre del todo con el catálogo de hoy, con un aviso para el dueño.
    const priced = await priceFromCatalog(env, origin, body, { lenient: true });
    if (priced.items.length === 0) {
      return fail("Ningún producto de la lista está en el catálogo.", 422);
    }
    const problem = priced.issues.length === 0
      ? null
      : `Revísalo con el cliente. ${priced.issues.join(" ")}`.slice(0, MAX_PROBLEM_LENGTH);
    const order = await insertOrder(db, {
      reference: record.reference,
      channel,
      status: "nuevo",
      items: priced.items,
      totalCents: priced.totalCents,
      payerName: channel === "yape" ? payerName : "",
      problem,
    }, await clientKey(request, now, "pedidos"), now);
    return json({ reference: order.reference, totalCents: order.totalCents }, 201);
  } catch (error) {
    if (error instanceof OrderError) {
      return fail(error.message, 422);
    }
    console.error("[pedidos]", error);
    return fail("No se pudo registrar el pedido.", 502);
  }
}

/**
 * Registra el pedido de un cobro en línea recién abierto (lo llama /api/pago/crear).
 * Si el código ya es de un pedido abierto (ver chooseCheckoutReference), ese
 * pedido se deja como está. Sin base de datos no hace nada: el cobro funciona igual.
 * @param {Request} request
 * @param {OrderEnv} env
 * @param {string} reference
 * @param {PricedOrder} priced
 * @returns {Promise<void>}
 */
export async function openCheckoutOrder(request, env, reference, priced) {
  if (env.TIENDA_DB === undefined) {
    return;
  }
  const now = new Date();
  await insertOrder(env.TIENDA_DB, {
    reference,
    channel: "mercadopago",
    status: "esperando_pago",
    items: priced.items,
    totalCents: priced.totalCents,
    payerName: "",
  }, await clientKey(request, now, "pedidos"), now);
}

/**
 * Consulta un pago en Mercado Pago.
 * @param {OrderEnv} env
 * @param {string} paymentId
 * @returns {Promise<PaymentSummary>}
 * @throws {Error} si Mercado Pago no responde o no conoce ese pago (con `status` HTTP).
 */
export function fetchPayment(env, paymentId) {
  return getPayment(/** @type {string} */ (env.MP_ACCESS_TOKEN), paymentId, env.MP_API_URL);
}

/**
 * Consulta un pago en Mercado Pago y lo concilia con su pedido (si hay base de datos).
 * Lo usan el aviso de Mercado Pago (webhook) y la tienda al volver del pago,
 * así el pedido queda al día aunque uno de los dos falle.
 * @param {OrderEnv} env
 * @param {string} paymentId
 * @returns {Promise<{ payment: PaymentSummary, order: StoredOrder | null, matches: boolean }>}
 */
export async function applyPayment(env, paymentId) {
  return reconcilePayment(env, await fetchPayment(env, paymentId));
}

/**
 * Concilia un pago ya consultado con su pedido: lo marca pagado, a revisar, etc.
 * @param {OrderEnv} env
 * @param {PaymentSummary} payment
 * @returns {Promise<{ payment: PaymentSummary, order: StoredOrder | null, matches: boolean }>}
 * @throws {Error} si la base de datos falla.
 */
export async function reconcilePayment(env, payment) {
  const db = env.TIENDA_DB;
  if (db === undefined || !isOrderReference(payment.reference)) {
    return { payment, order: null, matches: false };
  }
  const order = await getOrder(db, payment.reference);
  if (order === null) {
    return { payment, order: null, matches: false };
  }
  const result = reconcile(order, payment);
  const nothingChanges = !result.record && result.status === order.status && result.problem === order.problem;
  if (nothingChanges) {
    // Aviso repetido, o intento fallido que llega después del pago aprobado.
    return { payment, order, matches: result.matches };
  }
  const now = new Date();
  if (!result.record) {
    // Cambia el estado (p. ej. cobro doble) pero el pago registrado sigue siendo el primero.
    const flagged = await updateStatus(db, order.reference, result.status, result.problem, now);
    return { payment, order: flagged, matches: result.matches };
  }
  const updated = await recordPayment(db, order.reference, {
    id: payment.id,
    status: payment.status,
    amountCents: payment.amountCents,
    method: payment.method,
    approvedAt: payment.approvedAt,
  }, result.status, result.problem, now);
  return { payment, order: updated, matches: result.matches };
}

/**
 * GET /api/pedidos: lista para el panel, por páginas.
 *
 * Sin parámetros entrega los pedidos más recientes. Si quedan más, la
 * respuesta trae `next`: enviándolo en `?antes=` se recibe la página
 * siguiente. Así el panel puede descargar una copia de todos los pedidos,
 * por muchos que sean.
 * @param {Request} request
 * @param {OrderEnv} env
 * @param {typeof fetch} [fetcher]
 * @param {number} [pageSize]  Pedidos por página; solo las pruebas pasan uno distinto.
 * @returns {Promise<Response>}
 */
export async function listOrdersForAdmin(request, env, fetcher, pageSize = ORDERS_PAGE_SIZE) {
  const denied = await requireAdmin(request, env, fetcher);
  if (denied !== null) {
    return denied;
  }
  const onlinePayments = typeof env.MP_ACCESS_TOKEN === "string" && env.MP_ACCESS_TOKEN !== "";
  if (env.TIENDA_DB === undefined) {
    return json({ orders: [], next: null, configured: false, onlinePayments });
  }

  const rawCursor = new URL(request.url).searchParams.get("antes");
  const before = rawCursor === null ? null : readOrderCursor(rawCursor);
  if (rawCursor !== null && before === null) {
    return fail("No se pudo seguir leyendo los pedidos: la marca de página no es válida.", 400);
  }

  // Abrir los pedidos es también el momento de soltar lo que ya no hace falta guardar.
  await forgetOldPayers(env.TIENDA_DB, new Date());
  const orders = await listOrders(env.TIENDA_DB, pageSize, before);
  // Una página llena puede tener otra detrás; una a medias es la última.
  const next = orders.length === pageSize ? orderCursorOf(orders[orders.length - 1]) : null;
  return json({ orders, next, configured: true, onlinePayments });
}

/**
 * PATCH /api/pedidos/<código>: el dueño cambia el estado.
 * @param {Request} request
 * @param {OrderEnv} env
 * @param {string} reference
 * @param {typeof fetch} [fetcher]
 * @returns {Promise<Response>}
 */
export async function updateOrderStatus(request, env, reference, fetcher) {
  const denied = await requireAdmin(request, env, fetcher);
  if (denied !== null) {
    return denied;
  }
  const db = env.TIENDA_DB;
  if (db === undefined || !isOrderReference(reference)) {
    return fail("Pedido no encontrado.", 404);
  }
  const body = await readSmallJson(request, 1024);
  const status = typeof body === "object" && body !== null ? /** @type {Record<string, unknown>} */ (body).status : undefined;
  if (!isOrderStatus(status)) {
    return fail("Estado no válido.", 422);
  }
  const order = await getOrder(db, reference);
  if (order === null) {
    return fail("Pedido no encontrado.", 404);
  }
  if (!canTransition(order.status, status)) {
    return fail("Ese cambio de estado no está permitido.", 409);
  }
  // Al resolver un pedido a mano, el aviso de «revisar» deja de aplicar.
  const updated = await updateStatus(db, reference, status, null, new Date());
  return json({ order: updated });
}
