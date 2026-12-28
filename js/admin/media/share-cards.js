// @ts-check

/**
 * @file Tarjetas de todos los productos, para publicar.
 * Responsabilidad única: decidir qué tarjetas para compartir hacen falta,
 * dibujar solo esas (varias a la vez) y dar la ruta de cada una.
 *
 * Cada tarjeta lleva en su nombre una huella de lo que muestra (nombre,
 * precio, oferta, stock y foto): "compartir-p001-3f9a1c2b7d.jpg". Si el
 * repositorio ya tiene ese archivo, la tarjeta está al día y no se vuelve a
 * dibujar ni a subir. Al cambiar el precio cambia la huella, se dibuja una
 * nueva y la vieja se borra sola (deja de usarse).
 */

import { renderShareCard } from "./share-card.js";
import { isSoldOut } from "../../domain/availability.js";
import { shownPrice } from "../../domain/line-price.js";
import { mapWithConcurrency } from "../../lib/task-pool.js";
import { gitBlobSha } from "../github/git-blob.js";
import { pendingBlob } from "../image-store.js";

/** @typedef {import("../../types.js").Product} Product */

/**
 * Versión del diseño de la tarjeta: subirla obliga a redibujarlas todas
 * (por ejemplo, si cambia el logo o la tipografía).
 * 3: las fotos con fondo propio llenan su cuadro, como en la tienda.
 */
export const CARD_DESIGN_VERSION = 3;

/** Tarjetas que se dibujan a la vez (cada una descarga una foto y codifica un JPEG). */
const RENDER_CONCURRENCY = 4;

/**
 * @typedef {Object} ShareCards
 * @property {Array<{ path: string, data: Blob }>} files  Solo las tarjetas nuevas.
 * @property {Map<string, string>} paths  id del producto → ruta de su tarjeta (nuevas y existentes).
 * @property {number} reused  Tarjetas que ya estaban al día.
 */

/**
 * Lo que la tarjeta dibuja de un producto (si cambia, cambia la tarjeta).
 * @param {Product} product
 * @param {string} photoId  Huella Git de la foto (la misma esté publicada o recién subida).
 * @returns {string}
 */
export function cardContent(product, photoId) {
  const shown = shownPrice(product);
  const content = [
    CARD_DESIGN_VERSION,
    // El nombre, como se guarda en el catálogo (sin espacios de sobra en los extremos). Un espacio
    // escrito al final no cambia el dibujo: si contara, la tarjeta se volvería a subir en la
    // publicación siguiente, cuando el panel relee el nombre ya limpio.
    product.name.trim(),
    shown.cents,
    shown.compareAt ?? null,
    product.saleEndsAt ?? null,
    isSoldOut(product),
    product.images[0],
    photoId,
  ];
  // «Desde» solo se añade cuando se dibuja: así la huella de las tarjetas ya
  // publicadas no cambia y no hay que volver a subirlas todas.
  if (shown.isFrom) {
    content.push("desde");
  }
  return JSON.stringify(content);
}

/**
 * Huella corta (10 caracteres hexadecimales de SHA-256).
 * @param {string} text
 * @returns {Promise<string>}
 */
export async function shortHash(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].slice(0, 5).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Huella Git de la foto principal: la del repositorio si ya está publicada; si
 * es nueva, se calcula igual que la calculará GitHub, así la huella de la
 * tarjeta no cambia entre la primera publicación y las siguientes.
 * @param {string} photo
 * @param {ReadonlyMap<string, string>} published
 * @returns {Promise<string>}
 */
async function photoIdentity(photo, published) {
  const known = published.get(photo);
  if (known !== undefined) {
    return known;
  }
  const blob = pendingBlob(photo);
  if (blob !== undefined) {
    return gitBlobSha(new Uint8Array(await blob.arrayBuffer()));
  }
  return photo;
}

/**
 * Ruta de la tarjeta: en la carpeta de la foto principal, con el id del
 * producto y la huella de su contenido en el nombre.
 * @param {Product} product
 * @param {string} hash
 * @returns {string}
 */
export function shareCardPath(product, hash) {
  const photo = product.images[0];
  const folder = photo.slice(0, photo.lastIndexOf("/"));
  return `${folder}/compartir-${product.id}-${hash}.jpg`;
}

/**
 * @param {readonly Product[]} products
 * @param {ReadonlyMap<string, string>} published  Archivos del repositorio: ruta → huella Git.
 * @param {(done: number, total: number) => void} [onProgress]  Avance del dibujo de las tarjetas nuevas.
 * @returns {Promise<ShareCards>}
 */
export async function buildShareCards(products, published, onProgress) {
  const withPhoto = products.filter((product) => product.images.length > 0);
  /** @type {ShareCards} */
  const result = { files: [], paths: new Map(), reused: 0 };

  // 1. Huella de cada tarjeta; las que ya están en el repositorio se reutilizan.
  /** @type {Array<{ product: Product, path: string }>} */
  const toRender = [];
  for (const product of withPhoto) {
    const photo = product.images[0];
    const path = shareCardPath(product, await shortHash(cardContent(product, await photoIdentity(photo, published))));
    if (published.has(path)) {
      result.paths.set(product.id, path);
      result.reused += 1;
    } else {
      toRender.push({ product, path });
    }
  }

  // 2. Solo las nuevas se dibujan, varias a la vez.
  const rendered = await mapWithConcurrency(toRender, RENDER_CONCURRENCY, async ({ product, path }) => {
    try {
      return { product, path, data: await renderShareCard(product) };
    } catch (error) {
      // Una foto que no carga no debe impedir publicar: ese producto se comparte con su foto normal.
      console.warn(`[tarjetas] ${product.name}:`, error);
      return null;
    }
  }, onProgress);

  for (const card of rendered) {
    if (card !== null) {
      result.files.push({ path: card.path, data: card.data });
      result.paths.set(card.product.id, card.path);
    }
  }
  return result;
}
