// @ts-check

/**
 * @file Tutorial guiado del panel.
 * Responsabilidad única: recorrer los pasos de tour-steps.js resaltando cada
 * elemento con un foco y una tarjeta explicativa.
 *
 * - Va dentro de un <dialog> modal: el resto del panel queda inerte mientras
 *   dura, y Esc lo cierra de forma nativa.
 * - El foco es un recuadro con una sombra enorme que oscurece todo lo demás.
 * - Se abre solo la primera vez (marca en localStorage) y se repite con el botón
 *   «Tutorial».
 */

import { el, requireElement } from "../../lib/dom.js";
import { TOUR_STEPS } from "../tour/tour-steps.js";
import { padRect, placeCard } from "../tour/tour-position.js";

/** @typedef {import("../tour/tour-steps.js").TourStep} TourStep */
/** @typedef {import("../tour/tour-position.js").Rect} Rect */

/** Clave de localStorage que indica que el tutorial ya se vio. */
const DONE_KEY = "nua:admin:tour-done";

/** Margen alrededor del elemento resaltado, en píxeles. */
const SPOTLIGHT_PAD = 6;

/**
 * @typedef {Object} ResolvedStep
 * @property {TourStep} step
 * @property {HTMLElement | null} element  null en los pasos sin elemento (tarjeta centrada).
 */

/**
 * ¿El elemento existe y ocupa espacio en pantalla? (Un menú cerrado no cuenta.)
 * @param {Element} element
 * @returns {element is HTMLElement}
 */
function isShown(element) {
  if (!(element instanceof HTMLElement)) {
    return false;
  }
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/**
 * Pasos disponibles ahora mismo: se saltan los que señalan algo que no existe.
 * @param {readonly TourStep[]} steps
 * @returns {ResolvedStep[]}
 */
function resolveSteps(steps) {
  /** @type {ResolvedStep[]} */
  const resolved = [];
  for (const step of steps) {
    if (step.target === null) {
      resolved.push({ step, element: null });
      continue;
    }
    const element = document.querySelector(step.target);
    if (element !== null && isShown(element)) {
      resolved.push({ step, element });
    }
  }
  return resolved;
}

/**
 * Rectángulo de un elemento recortado a la ventana (un elemento muy alto, como la
 * lista de productos, no debe dejar el foco fuera de la pantalla).
 * @param {HTMLElement} element
 * @returns {Rect}
 */
function visibleRect(element) {
  const rect = element.getBoundingClientRect();
  const top = Math.max(rect.top, 0);
  const left = Math.max(rect.left, 0);
  const bottom = Math.min(rect.bottom, window.innerHeight);
  const right = Math.min(rect.right, window.innerWidth);
  return { top, left, width: Math.max(right - left, 0), height: Math.max(bottom - top, 0) };
}

/**
 * Lee la marca de «tutorial visto» (localStorage puede fallar en modo privado).
 * @returns {boolean}
 */
function wasSeen() {
  try {
    return localStorage.getItem(DONE_KEY) === "1";
  } catch {
    return true;
  }
}

/** Guarda la marca de «tutorial visto». */
function markSeen() {
  try {
    localStorage.setItem(DONE_KEY, "1");
  } catch {
    // Sin almacenamiento, el tutorial simplemente volverá a ofrecerse.
  }
}

/**
 * Abre el tutorial desde el primer paso.
 * @returns {void}
 */
export function startTour() {
  if (document.querySelector(".tour") !== null) {
    return;
  }
  const steps = resolveSteps(TOUR_STEPS);
  if (steps.length === 0) {
    return;
  }
  let index = 0;

  const spotlight = el("div", { className: "tour__spotlight", attrs: { "aria-hidden": "true" } });
  const progress = el("p", { className: "tour__progress mono" });
  const title = el("h2", { className: "tour__title", attrs: { id: "tour-title" } });
  const body = el("p", { className: "tour__body", attrs: { id: "tour-body" } });
  const back = el("button", { className: "button button--ghost button--small", text: "Atrás", attrs: { type: "button" } });
  const next = el("button", { className: "button button--small", text: "Siguiente", attrs: { type: "button" } });
  const skip = el("button", { className: "link-button tour__skip", text: "Saltar tutorial", attrs: { type: "button" } });

  const card = el("div", { className: "tour__card" }, [
    progress,
    title,
    body,
    el("div", { className: "tour__actions" }, [skip, el("div", { className: "tour__nav" }, [back, next])]),
  ]);
  const dialog = el("dialog", {
    className: "tour",
    attrs: { "aria-labelledby": "tour-title", "aria-describedby": "tour-body" },
  }, [spotlight, card]);

  /** Coloca el foco y la tarjeta según el paso actual (también al cambiar el tamaño o desplazar). */
  function layout() {
    const current = steps[index];
    const cardSize = { width: card.offsetWidth, height: card.offsetHeight };
    const viewport = { width: window.innerWidth, height: window.innerHeight };

    /** @type {Rect | null} */
    let target = null;
    if (current.element !== null) {
      target = padRect(visibleRect(current.element), SPOTLIGHT_PAD);
      spotlight.hidden = false;
      spotlight.style.setProperty("--tour-top", `${target.top}px`);
      spotlight.style.setProperty("--tour-left", `${target.left}px`);
      spotlight.style.setProperty("--tour-width", `${target.width}px`);
      spotlight.style.setProperty("--tour-height", `${target.height}px`);
    } else {
      spotlight.hidden = true;
    }
    dialog.dataset.empty = String(current.element === null);

    const position = placeCard(target, cardSize, viewport);
    card.style.setProperty("--tour-card-top", `${position.top}px`);
    card.style.setProperty("--tour-card-left", `${position.left}px`);
    card.dataset.placement = position.placement;
  }

  /**
   * Muestra un paso: cambia el texto, desplaza la página hasta el elemento y recoloca.
   * @param {number} nextIndex
   */
  function show(nextIndex) {
    index = nextIndex;
    const current = steps[index];
    const isLast = index === steps.length - 1;
    progress.textContent = `Paso ${index + 1} de ${steps.length}`;
    title.textContent = current.step.title;
    body.textContent = current.step.body;
    back.disabled = index === 0;
    next.textContent = isLast ? "Terminar" : "Siguiente";
    skip.hidden = isLast;

    current.element?.scrollIntoView({ block: "center", inline: "nearest" });
    layout();
    next.focus();
  }

  /** Cierra el tutorial y recuerda que ya se vio. */
  function finish() {
    markSeen();
    dialog.close();
  }

  next.addEventListener("click", () => {
    if (index === steps.length - 1) {
      finish();
      return;
    }
    show(index + 1);
  });
  back.addEventListener("click", () => {
    if (index > 0) {
      show(index - 1);
    }
  });
  skip.addEventListener("click", finish);

  dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      next.click();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      back.click();
    }
  });
  // Esc (cancel nativo del <dialog>) también cuenta como «visto».
  dialog.addEventListener("cancel", markSeen);

  const relayout = () => layout();
  window.addEventListener("resize", relayout);
  window.addEventListener("scroll", relayout, { capture: true, passive: true });
  dialog.addEventListener("close", () => {
    window.removeEventListener("resize", relayout);
    window.removeEventListener("scroll", relayout, { capture: true });
    dialog.remove();
    requireElement("[data-tour-start]", HTMLButtonElement).focus();
  });

  document.body.appendChild(dialog);
  dialog.showModal();
  show(0);
}

/**
 * Conecta el botón «Tutorial» y abre el recorrido solo la primera vez.
 * @returns {void}
 */
export function initTour() {
  const button = requireElement("[data-tour-start]", HTMLButtonElement);
  button.addEventListener("click", startTour);

  if (!wasSeen()) {
    // Espera a que el editor termine de pintarse para poder señalar sus secciones.
    requestAnimationFrame(() => requestAnimationFrame(startTour));
  }
}
