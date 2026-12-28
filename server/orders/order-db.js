// @ts-check

/**
 * @file Pedidos en Cloudflare D1.
 * Responsabilidad única: crear la tabla de pedidos si no existe, guardar
 * pedidos nuevos (sin duplicar un mismo código), leerlos, cambiar su estado y
 * registrar el pago conciliado.
 */

/** @typedef {import("../db.js").D1Database} D1Database */
/** @typedef {import("../../js/domain/order-status.js").OrderStatus} OrderStatus */
/** @typedef {import("../../js/domain/order-status.js").OrderChannel} OrderChannel */
/** @typedef {import("../checkout.js").ChargeItem} ChargeItem */

/**
 * Pago registrado en el pedido (lo que informó Mercado Pago).
 * @typedef {Object} OrderPayment
 * @property {string} id
 * @property {string} status
 * @property {number} amountCents
 * @property {string} method
 * @property {string | null} approvedAt
 */

/**
 * @typedef {Object} StoredOrder
 * @property {string} reference
 * @property {string} createdAt
 * @property {string} updatedAt
 * @property {OrderChannel} channel
 * @property {OrderStatus} status
 * @property {ChargeItem[]} items
 * @property {number} totalCents
 * @property {string} payerName    Nombre con el que dijo yapear (solo Yape).
 * @property {OrderPayment | null} payment
 * @property {string | null} problem
 */

/**
 * @typedef {Object} NewOrder
 * @property {string} reference
 * @property {OrderChannel} channel
 * @property {OrderStatus} status
 * @property {ChargeItem[]} items
 * @property {number} totalCents
 * @property {string} payerName
 * @property {string | null} [problem]  Aviso para el dueño desde el primer momento (la lista no cuadra con el catálogo).
 */

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS pedidos (
    reference TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    channel TEXT NOT NULL,
    status TEXT NOT NULL,
    items TEXT NOT NULL,
    total_cents INTEGER NOT NULL,
    payer_name TEXT NOT NULL DEFAULT '',
    payment TEXT,
    problem TEXT,
    client_key TEXT NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS pedidos_fecha ON pedidos (created_at)",
  "CREATE INDEX IF NOT EXISTS pedidos_cliente ON pedidos (client_key, created_at)",
];

const COLUMNS = "reference, created_at, updated_at, channel, status, items, total_cents, payer_name, payment, problem";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Días que se conserva la huella anónima de quien hizo el pedido (se calcula
 * con su IP y el día). Solo sirve para limitar los envíos por hora: pasado
 * ese tiempo no aporta nada, y lo que no hace falta no se guarda.
 */
export const TRACE_KEEP_DAYS = 2;

/**
 * Días que se conserva el nombre con el que el cliente dijo yapear: el plazo
 * en que todavía puede llegar un reclamo por ese pedido. Después, del pedido
 * queda lo que se pidió y el total, que ya no dicen de quién era.
 */
export const PAYER_KEEP_DAYS = 730;

/** Bases ya preparadas en esta instancia. */
const ready = new WeakSet();

/**
 * @param {D1Database} db
 * @returns {Promise<void>}
 */
async function ensureSchema(db) {
  if (ready.has(db)) {
    return;
  }
  await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
  ready.add(db);
}

/**
 * @param {Record<string, unknown>} row
 * @returns {StoredOrder}
 */
function rowToOrder(row) {
  return {
    reference: String(row.reference),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    channel: /** @type {OrderChannel} */ (row.channel),
    status: /** @type {OrderStatus} */ (row.status),
    items: /** @type {ChargeItem[]} */ (JSON.parse(String(row.items))),
    totalCents: Number(row.total_cents),
    payerName: String(row.payer_name ?? ""),
    payment: typeof row.payment === "string" ? /** @type {OrderPayment} */ (JSON.parse(row.payment)) : null,
    problem: typeof row.problem === "string" ? row.problem : null,
  };
}

/**
 * Guarda un pedido. Si el código ya existe no se duplica ni cambian sus
 * productos ni su pago; solo se actualiza cómo llegó, en dos casos:
 *   - era «nuevo» por WhatsApp y ahora llega como Yape (el cliente envió
 *     primero la lista y luego yapeó): se anota el Yape;
 *   - estaba «esperando pago» en línea y ahora llega por WhatsApp o Yape (abrió
 *     el cobro, no pagó y terminó enviando la lista): pasa a «nuevo», que es
 *     un pedido por atender.
 * Un cobro en línea que se abre sobre un pedido existente no lo cambia: si se
 * paga, la conciliación lo marca «pagado».
 * @param {D1Database} db
 * @param {NewOrder} order
 * @param {string} clientKey
 * @param {Date} now
 * @returns {Promise<StoredOrder>}
 */
export async function insertOrder(db, order, clientKey, now) {
  await ensureSchema(db);
  const stamp = now.toISOString();
  const insert = db
    .prepare(`INSERT INTO pedidos (reference, created_at, updated_at, channel, status, items, total_cents, payer_name, problem, client_key)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (reference) DO UPDATE SET
        channel = excluded.channel,
        status = 'nuevo',
        payer_name = excluded.payer_name,
        updated_at = excluded.updated_at
      WHERE excluded.channel IN ('whatsapp', 'yape')
        AND (
          (pedidos.status = 'nuevo' AND pedidos.channel = 'whatsapp' AND excluded.channel = 'yape')
          OR pedidos.status = 'esperando_pago'
        )`)
    .bind(order.reference, stamp, stamp, order.channel, order.status, JSON.stringify(order.items), order.totalCents, order.payerName, order.problem ?? null, clientKey);
  // En el mismo viaje a la base se sueltan las huellas que ya no sirven para el límite por hora.
  await db.batch([insert, forgetTraces(db, now)]);
  return /** @type {StoredOrder} */ (await getOrder(db, order.reference));
}

/**
 * Sentencia que borra las huellas de los pedidos de hace más de TRACE_KEEP_DAYS.
 *
 * `client_key > ''` usa el índice por huella: solo recorre los pedidos que
 * todavía la conservan, que son los de los últimos días.
 * @param {D1Database} db
 * @param {Date} now
 * @returns {import("../db.js").D1Statement}
 */
function forgetTraces(db, now) {
  const limit = new Date(now.getTime() - TRACE_KEEP_DAYS * DAY_MS).toISOString();
  return db.prepare("UPDATE pedidos SET client_key = '' WHERE client_key > '' AND created_at < ?").bind(limit);
}

/**
 * Borra de los pedidos antiguos el nombre con el que se dijo yapear.
 * @param {D1Database} db
 * @param {Date} now
 * @returns {Promise<void>}
 */
export async function forgetOldPayers(db, now) {
  await ensureSchema(db);
  const limit = new Date(now.getTime() - PAYER_KEEP_DAYS * DAY_MS).toISOString();
  await db.prepare("UPDATE pedidos SET payer_name = '' WHERE created_at < ? AND payer_name > ''").bind(limit).run();
}

/**
 * @param {D1Database} db
 * @param {string} reference
 * @returns {Promise<StoredOrder | null>}
 */
export async function getOrder(db, reference) {
  await ensureSchema(db);
  const row = await db.prepare(`SELECT ${COLUMNS} FROM pedidos WHERE reference = ?`).bind(reference).first();
  return row === null ? null : rowToOrder(row);
}

/**
 * Marca de página: el último pedido de la página anterior.
 * @typedef {Object} OrderCursor
 * @property {string} createdAt
 * @property {string} reference
 */

/**
 * Pedidos más recientes primero, por páginas.
 *
 * A igual instante se ordenan por código: así el orden es total y una página
 * empieza exactamente donde terminó la anterior, sin saltarse ni repetir un
 * pedido registrado en el mismo milisegundo que el último de ella.
 * @param {D1Database} db
 * @param {number} limit
 * @param {OrderCursor | null} [before]  Solo los que van después de este pedido (más antiguos); null para la primera página.
 * @returns {Promise<StoredOrder[]>}
 */
export async function listOrders(db, limit, before = null) {
  await ensureSchema(db);
  const order = "ORDER BY created_at DESC, reference DESC LIMIT ?";
  const statement = before === null
    ? db.prepare(`SELECT ${COLUMNS} FROM pedidos ${order}`).bind(limit)
    : db
      .prepare(`SELECT ${COLUMNS} FROM pedidos WHERE created_at < ? OR (created_at = ? AND reference < ?) ${order}`)
      .bind(before.createdAt, before.createdAt, before.reference, limit);
  const { results } = await statement.all();
  return results.map(rowToOrder);
}

/**
 * Pedidos registrados por un cliente desde un instante.
 * @param {D1Database} db
 * @param {string} clientKey
 * @param {Date} since
 * @returns {Promise<number>}
 */
export async function countRecentOrders(db, clientKey, since) {
  await ensureSchema(db);
  const row = await db.prepare("SELECT COUNT(*) AS n FROM pedidos WHERE client_key = ? AND created_at > ?").bind(clientKey, since.toISOString()).first();
  return row === null ? 0 : Number(row.n);
}

/**
 * Cambia el estado (y opcionalmente el motivo para revisar).
 * @param {D1Database} db
 * @param {string} reference
 * @param {OrderStatus} status
 * @param {string | null} problem
 * @param {Date} now
 * @returns {Promise<StoredOrder | null>}
 */
export async function updateStatus(db, reference, status, problem, now) {
  await ensureSchema(db);
  await db.prepare("UPDATE pedidos SET status = ?, problem = ?, updated_at = ? WHERE reference = ?").bind(status, problem, now.toISOString(), reference).run();
  return getOrder(db, reference);
}

/**
 * Registra el pago conciliado y el estado que le corresponde.
 * @param {D1Database} db
 * @param {string} reference
 * @param {OrderPayment} payment
 * @param {OrderStatus} status
 * @param {string | null} problem
 * @param {Date} now
 * @returns {Promise<StoredOrder | null>}
 */
export async function recordPayment(db, reference, payment, status, problem, now) {
  await ensureSchema(db);
  await db
    .prepare("UPDATE pedidos SET payment = ?, status = ?, problem = ?, updated_at = ? WHERE reference = ?")
    .bind(JSON.stringify(payment), status, problem, now.toISOString(), reference)
    .run();
  return getOrder(db, reference);
}
