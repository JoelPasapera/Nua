// @ts-check

/**
 * @file Cómo se compra en la tienda.
 * Responsabilidad única: decidir qué se le cuenta al cliente sobre el proceso
 * de compra: los pasos (iguales para todos, porque así funciona la tienda) y
 * los datos que la tienda haya escrito en el panel (zona de entrega, plazo y
 * costo, recojo, horario, formas de pago).
 *
 * Lo usan las dos mitades de la tienda, como js/domain/storefront.js: el
 * navegador crea los elementos (js/ui/how-to-buy.js, «Mi lista», la ficha) y
 * el servidor escribe ese mismo HTML en la página (server/store-markup.js).
 * Un dato vacío no se muestra: la tienda nunca promete lo que nadie escribió.
 * Funciones puras: se prueban en Node.
 */

/** @typedef {import("../data/store-settings.js").StoreSettings} StoreSettings */
/** @typedef {import("../data/store-settings.js").PurchaseSettings} PurchaseSettings */

/**
 * Un paso para comprar.
 * @typedef {Object} PurchaseStep
 * @property {string} title
 * @property {string} text
 */

/**
 * Un dato de compra escrito por la tienda.
 * @typedef {Object} PurchaseDetail
 * @property {keyof PurchaseSettings} id
 * @property {string} label  Qué es ("Zona de entrega").
 * @property {string} text   Lo que escribió la tienda.
 */

/** Los datos, en el orden en que se leen: primero si me llega, luego cuándo y cuánto, y al final cómo pago. */
/** @type {ReadonlyArray<{ id: keyof PurchaseSettings, label: string }>} */
const DETAIL_ORDER = Object.freeze([
  { id: "area", label: "Zona de entrega" },
  { id: "shipping", label: "Plazo y costo del envío" },
  { id: "pickup", label: "Recojo" },
  { id: "hours", label: "Horario de atención" },
  { id: "payment", label: "Formas de pago" },
]);

/** Lo que interesa al decidir si se pide: si llega, cuánto tarda y cuesta, y si se puede recoger. */
/** @type {ReadonlyArray<keyof PurchaseSettings>} */
export const DELIVERY_DETAILS = Object.freeze(["area", "shipping", "pickup"]);

/** Lo que interesa al cerrar el pedido en «Mi lista»: la entrega y cómo se paga. */
/** @type {ReadonlyArray<keyof PurchaseSettings>} */
export const ORDER_DETAILS = Object.freeze(["area", "shipping", "pickup", "payment"]);

/**
 * Pasos para comprar, en orden.
 * @param {StoreSettings} settings
 * @returns {PurchaseStep[]}
 */
export function purchaseSteps(settings) {
  const payBefore = settings.pagos.mercadoPago
    ? "Si quieres, págalo antes en línea con tarjeta o Yape."
    : "Si quieres, págalo antes con Yape.";
  return [
    { title: "Arma tu lista", text: "Añade lo que necesitas con el botón «Añadir» y elige cantidades." },
    { title: "Envíanos el pedido", text: `Desde «Mi lista», por WhatsApp. ${payBefore}` },
    { title: "Coordinamos la entrega", text: "Te confirmamos por WhatsApp el total y cuándo lo recibes." },
  ];
}

/**
 * Datos de compra que la tienda ha escrito, en orden. Los vacíos no salen.
 * @param {PurchaseSettings} purchase
 * @param {ReadonlyArray<keyof PurchaseSettings>} [only]  Si se indica, solo esos datos.
 * @returns {PurchaseDetail[]}
 */
export function purchaseDetails(purchase, only) {
  /** @type {PurchaseDetail[]} */
  const details = [];
  for (const { id, label } of DETAIL_ORDER) {
    const text = purchase[id];
    const wanted = only === undefined || only.includes(id);
    if (wanted && text !== "") {
      details.push({ id, label, text });
    }
  }
  return details;
}
