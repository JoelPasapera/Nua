// @ts-check

/**
 * @file Galería de imágenes de la ficha.
 * Responsabilidad única: mostrar una imagen grande y miniaturas para cambiarla.
 *
 * Controles: clic en una miniatura, flechas ← → sobre la imagen grande o las
 * miniaturas, y deslizar con el dedo en pantallas táctiles.
 */

import { el } from "../../lib/dom.js";
import { createProductImage } from "./product-image.js";

/** Distancia mínima (px) de un gesto horizontal para cambiar de imagen. */
const SWIPE_THRESHOLD = 40;

/**
 * @param {readonly string[]} images
 * @param {string} productName
 * @returns {HTMLElement}
 */
export function createGallery(images, productName) {
  let current = 0;
  const total = images.length;

  const stage = el("div", {
    className: "gallery__stage",
    attrs: { tabindex: total > 1 ? 0 : false, "aria-roledescription": total > 1 ? "galería" : false },
    // El escenario es el recuadro de la foto grande: si va a sangre, lo ocupa entero (photo-backdrop.js).
    dataset: { photoFrame: "" },
  });

  const counter = el("p", { className: "gallery__counter mono", attrs: { "aria-live": "polite" } });

  const thumbs = images.map((src, index) =>
    el("button", {
      className: "gallery__thumb",
      attrs: { type: "button", "aria-label": `Ver imagen ${index + 1} de ${total}` },
      // Cada miniatura es su propio recuadro: su fondo no cambia el de la foto grande.
      dataset: { photoFrame: "" },
      on: { click: () => show(index) },
    }, [createProductImage(src, { size: 120 })]),
  );

  /** @param {number} index */
  function show(index) {
    current = (index + total) % total;

    const image = createProductImage(images[current], {
      size: 800,
      eager: true,
      alt: total > 1 ? `${productName}, imagen ${current + 1} de ${total}` : productName,
      className: "product-img product-img--large",
    });
    stage.replaceChildren(image);

    thumbs.forEach((thumb, thumbIndex) => {
      thumb.setAttribute("aria-pressed", String(thumbIndex === current));
    });
    counter.textContent = total > 1 ? `${current + 1} / ${total}` : "";
  }

  /* ---- Teclado ---- */
  /** @param {KeyboardEvent} event */
  function onKey(event) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      show(current + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      show(current - 1);
    }
  }

  /* ---- Gesto táctil ---- */
  let touchStartX = 0;
  stage.addEventListener("touchstart", (event) => {
    touchStartX = event.changedTouches[0]?.clientX ?? 0;
  }, { passive: true });
  stage.addEventListener("touchend", (event) => {
    const deltaX = (event.changedTouches[0]?.clientX ?? 0) - touchStartX;
    if (Math.abs(deltaX) >= SWIPE_THRESHOLD) {
      show(deltaX < 0 ? current + 1 : current - 1);
    }
  });

  show(0);

  if (total <= 1) {
    return el("div", { className: "gallery" }, [stage]);
  }

  stage.addEventListener("keydown", onKey);
  const thumbList = el("div", { className: "gallery__thumbs", attrs: { role: "group", "aria-label": "Imágenes del producto" } }, thumbs);
  thumbList.addEventListener("keydown", onKey);

  return el("div", { className: "gallery" }, [stage, counter, thumbList]);
}
