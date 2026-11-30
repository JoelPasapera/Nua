// @ts-check

/**
 * @file Código del pedido en curso y del último cobro en línea.
 * Responsabilidad única: recordar en este navegador
 *   - el código de pedido de la lista actual, y
 *   - el código y el total del último cobro abierto en Mercado Pago, para
 *     comprobar al volver que el pago corresponde a ese pedido.
 *
 * Cuándo se conserva el código de una lista:
 *   - mientras la lista no cambie y no se haya enviado, siempre (aún no existe
 *     ningún pedido con ese código);
 *   - una vez enviada, durante un día: reenviarla (un doble toque, o enviarla
 *     por WhatsApp y luego pagarla en línea) es el mismo pedido;
 *   - pasado ese día, o si la lista enviada se vació entretanto, la misma
 *     lista es un pedido nuevo (una recompra) y recibe otro código. Sin esto,
 *     el segundo pedido llevaría el código del primero y no aparecería en el panel.
 */

import { isOrderReference, newOrderReference } from "../domain/order-reference.js";

/** @typedef {import("../types.js").CartLine} CartLine */

const LIST_KEY = "nua:v2:order-ref";
const CHECKOUT_KEY = "nua:v2:checkout";

/** Tiempo durante el que reenviar la misma lista cuenta como el mismo pedido. */
export const RESEND_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Código guardado de una lista.
 * @typedef {Object} ListReference
 * @property {string} reference
 * @property {string} signature       Firma de la lista a la que pertenece.
 * @property {number | null} sentAt   Momento (ms) del primer envío; null si aún no se envió.
 */

/**
 * Firma de una lista: cambia si cambia cualquier producto, variante o cantidad.
 * @param {readonly CartLine[]} lines
 * @returns {string}
 */
export function cartSignature(lines) {
  return lines
    .map((line) => `${line.productId}/${line.variantId}×${line.qty}`)
    .sort()
    .join(",");
}

/**
 * Decide el código de una lista. Función pura.
 * @param {ListReference | null} saved  Lo último guardado.
 * @param {string} signature            Firma de la lista actual.
 * @param {number} now                  Milisegundos.
 * @param {() => string} generate       Crea un código nuevo.
 * @returns {ListReference}  El mismo `saved` si sigue valiendo; si no, uno nuevo sin enviar.
 */
export function listReferenceFor(saved, signature, now, generate) {
  const stillValid = saved !== null
    && saved.signature === signature
    && isOrderReference(saved.reference)
    && (saved.sentAt === null || now - saved.sentAt < RESEND_WINDOW_MS);
  return stillValid ? saved : { reference: generate(), signature, sentAt: null };
}

/**
 * Qué queda guardado cuando la lista se vacía. Función pura.
 *
 * Una lista ya enviada que se vacía es, para el cliente, un pedido terminado:
 * lo que arme después es otro pedido aunque repita los mismos productos, y
 * debe llevar otro código. Si aún no se había enviado, el código se conserva:
 * no existe ningún pedido con él, y «Deshacer» devuelve la lista tal cual.
 * @param {ListReference | null} saved
 * @returns {ListReference | null}
 */
export function listReferenceAfterEmptying(saved) {
  const wasSent = saved !== null && saved.sentAt !== null;
  return wasSent ? null : saved;
}

/**
 * @param {string} key
 * @returns {Record<string, unknown> | null}
 */
function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    const value = raw === null ? null : JSON.parse(raw);
    return typeof value === "object" && value !== null ? value : null;
  } catch {
    return null;
  }
}

/**
 * @param {string} key
 * @param {unknown} value
 * @returns {void}
 */
function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Sin almacenamiento: el código se regenera en cada carga, sin más problema.
  }
}

/** Código de la última lista mientras el almacenamiento no esté disponible. */
/** @type {ListReference | null} */
let memory = null;

/**
 * Lo guardado, con forma comprobada. (Los códigos guardados por versiones
 * anteriores no traen `sentAt`: se toman como aún no enviados.)
 * @returns {ListReference | null}
 */
function readSaved() {
  if (memory !== null) {
    return memory;
  }
  const saved = readJson(LIST_KEY);
  if (saved === null || typeof saved.reference !== "string" || typeof saved.signature !== "string") {
    return null;
  }
  return { reference: saved.reference, signature: saved.signature, sentAt: typeof saved.sentAt === "number" ? saved.sentAt : null };
}

/**
 * @param {ListReference} record
 * @returns {void}
 */
function save(record) {
  memory = record;
  writeJson(LIST_KEY, record);
}

/**
 * Código vigente de una lista (se crea y guarda si hace falta).
 * @param {readonly CartLine[]} lines
 * @param {number} now
 * @returns {ListReference}
 */
function currentFor(lines, now) {
  const saved = readSaved();
  const current = listReferenceFor(saved, cartSignature(lines), now, newOrderReference);
  if (current !== saved) {
    save(current);
  }
  return current;
}

/**
 * Código de pedido para la lista actual.
 * @param {readonly CartLine[]} lines
 * @param {number} [now]
 * @returns {string}
 */
export function referenceForList(lines, now = Date.now()) {
  return currentFor(lines, now).reference;
}

/**
 * Anota que la lista se envió (por WhatsApp o Yape) con su código vigente.
 * Solo cuenta el primer envío: desde ahí corre el día en que se reutiliza.
 * @param {readonly CartLine[]} lines
 * @param {number} [now]
 * @returns {void}
 */
export function markListSent(lines, now = Date.now()) {
  const current = currentFor(lines, now);
  if (current.sentAt === null) {
    save({ ...current, sentAt: now });
  }
}

/**
 * La lista quedó vacía: si ya se había enviado, se retira su código
 * (ver listReferenceAfterEmptying).
 * @returns {void}
 */
export function retireSentList() {
  const saved = readSaved();
  if (listReferenceAfterEmptying(saved) === saved) {
    return;
  }
  memory = null;
  try {
    localStorage.removeItem(LIST_KEY);
  } catch {
    // Sin almacenamiento solo existía la copia en memoria, que ya se borró.
  }
}

/**
 * El servidor abrió el cobro de esta lista con este código (el mismo que se
 * le propuso, u otro si aquel ya era de un pedido cerrado): pasa a ser el de
 * la lista, para que WhatsApp y Mercado Pago hablen del mismo pedido.
 * @param {readonly CartLine[]} lines
 * @param {string} reference
 * @param {number} [now]
 * @returns {void}
 */
export function adoptReference(lines, reference, now = Date.now()) {
  if (!isOrderReference(reference)) {
    return;
  }
  const current = currentFor(lines, now);
  if (current.reference === reference) {
    markListSent(lines, now);
    return;
  }
  save({ reference, signature: cartSignature(lines), sentAt: now });
}

/**
 * Último cobro en línea abierto.
 * @typedef {Object} PendingCheckout
 * @property {string} reference
 * @property {number} totalCents
 */

/**
 * @param {PendingCheckout} checkout
 * @returns {void}
 */
export function rememberCheckout(checkout) {
  writeJson(CHECKOUT_KEY, checkout);
}

/**
 * @returns {PendingCheckout | null}
 */
export function readCheckout() {
  const saved = readJson(CHECKOUT_KEY);
  if (saved === null || !isOrderReference(saved.reference) || typeof saved.totalCents !== "number") {
    return null;
  }
  return { reference: saved.reference, totalCents: saved.totalCents };
}

/** @returns {void} */
export function forgetCheckout() {
  try {
    localStorage.removeItem(CHECKOUT_KEY);
  } catch {
    // Nada que borrar.
  }
}
