// @ts-check

/**
 * @file Visor de fotos a pantalla completa.
 * Responsabilidad única: mostrar una foto del producto ocupando toda la
 * pantalla y dejar ampliarla y moverla: pellizco o rueda para ampliar,
 * arrastre para moverla, doble toque para acercar y alejar, botones y teclado.
 *
 * La foto se abre al instante con la versión de la ficha, que ya está
 * descargada, y se cambia por la versión grande en cuanto llega, si existe
 * (js/domain/photo-name.js). La matemática de la vista está en
 * js/lib/pan-zoom.js; aquí solo se leen los gestos y se aplica el resultado.
 *
 * El botón «atrás» del teléfono cierra el visor y deja la ficha abierta: al
 * abrirse añade una entrada al historial y la retira al cerrarse.
 */

import { zoomPathOf } from "../../domain/photo-name.js";
import { el } from "../../lib/dom.js";
import { CLOSE_PATH, MINUS_PATH, NEXT_PATH, PLUS_PATH, PREVIOUS_PATH } from "../../lib/icons.js";
import { FITTED, clampView, isZoomed, maxScaleFor, panBy, zoomAbout } from "../../lib/pan-zoom.js";
import { containRect } from "../../lib/photo-fit.js";
import { createIcon } from "./icon.js";

/** @typedef {import("../../lib/pan-zoom.js").View} View */
/** @typedef {import("../../lib/pan-zoom.js").Frame} Frame */
/** @typedef {import("../../lib/pan-zoom.js").Point} Point */

/** Cuánto amplía o reduce cada pulsación de los botones «+» y «−». */
const BUTTON_ZOOM_FACTOR = 1.6;

/** Escala a la que lleva el doble toque. */
const DOUBLE_TAP_SCALE = 2.5;

/** Tiempo máximo entre dos toques para que cuenten como doble toque (ms). */
const DOUBLE_TAP_MS = 300;

/** Cuánto puede moverse un dedo sin que el toque deje de ser un toque (px). */
const TAP_SLOP_PX = 12;

/** Recorrido horizontal mínimo para pasar de foto al deslizar (px). */
const SWIPE_THRESHOLD_PX = 50;

/** Cuánto amplía la rueda del ratón por cada píxel de giro. */
const WHEEL_SENSITIVITY = 0.0015;

/** Lo mismo para el pellizco en un panel táctil, que llega como rueda con Ctrl y giros mucho más pequeños. */
const PINCH_WHEEL_SENSITIVITY = 0.01;

/** Píxeles por cada «línea» de rueda, en los navegadores que la miden en líneas. */
const WHEEL_LINE_PX = 33;

/** Cuánto mueve la foto cada pulsación de una flecha (px). */
const KEY_PAN_PX = 80;

/** Marca de la entrada que el visor añade al historial. */
const HISTORY_MARK = "nuaPhotoZoom";

/**
 * Fotos de las que ya se sabe, en esta visita, que no tienen versión grande:
 * no se vuelve a pedir cada vez que se abren.
 * @type {Set<string>}
 */
const withoutLargerVersion = new Set();

/**
 * @typedef {Object} PhotoZoomOptions
 * @property {readonly string[]} images            Fotos del producto, en su versión de la ficha.
 * @property {number} index                        Cuál se abre primero.
 * @property {string} productName
 * @property {readonly string[]} [captions]        Rótulo de cada foto, en el mismo orden (el nombre de cada tipo, por ejemplo).
 * @property {(index: number) => void} [onClose]   Recibe la foto que se estaba viendo al cerrar.
 */

/**
 * Un toque o un arrastre en curso, con un solo dedo.
 * @typedef {Object} SingleGesture
 * @property {Point} start             Dónde empezó.
 * @property {number} travelled        Lo más lejos que llegó de ese punto (px).
 * @property {boolean} zoomedAtStart   Si la foto ya estaba ampliada: entonces arrastrar la mueve, no pasa de foto.
 */

/**
 * @param {Point} a
 * @param {Point} b
 * @returns {number}
 */
function distanceBetween(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Abre el visor.
 * @param {PhotoZoomOptions} options
 * @returns {void}
 */
export function openPhotoZoom(options) {
  const { images, productName } = options;
  const total = images.length;
  let current = 0;
  /** true desde que se cierra: lo que llegue después (una foto que aún se descargaba) ya no se aplica. */
  let closed = false;

  /** @type {View} */
  let view = FITTED;
  /** @type {Frame} */
  let frame = { viewWidth: 0, viewHeight: 0, imageWidth: 0, imageHeight: 0 };
  let maxScale = DOUBLE_TAP_SCALE;

  /* ---- Piezas ---- */
  const image = el("img", { className: "photo-zoom__img", attrs: { alt: "", draggable: "false", decoding: "async" } });
  const stage = el("div", { className: "photo-zoom__stage" }, [image]);
  const counter = el("p", { className: "photo-zoom__counter mono", attrs: { "aria-live": "polite" } });

  /**
   * @param {string} iconPath
   * @param {string} label
   * @param {() => void} onClick
   * @param {string} [extraClass]
   * @returns {HTMLButtonElement}
   */
  function iconButton(iconPath, label, onClick, extraClass = "") {
    return el("button", {
      className: `photo-zoom__button ${extraClass}`.trim(),
      attrs: { type: "button", "aria-label": label, title: label },
      on: { click: onClick },
    }, [createIcon(iconPath)]);
  }

  const zoomOutButton = iconButton(MINUS_PATH, "Alejar", () => zoomFromCenter(1 / BUTTON_ZOOM_FACTOR));
  const zoomInButton = iconButton(PLUS_PATH, "Acercar", () => zoomFromCenter(BUTTON_ZOOM_FACTOR));
  const closeButton = iconButton(CLOSE_PATH, "Cerrar la foto ampliada", () => close());
  closeButton.autofocus = true;
  const previousButton = iconButton(PREVIOUS_PATH, "Foto anterior", () => show(current - 1), "photo-zoom__nav photo-zoom__nav--previous");
  const nextButton = iconButton(NEXT_PATH, "Foto siguiente", () => show(current + 1), "photo-zoom__nav photo-zoom__nav--next");
  previousButton.hidden = total <= 1;
  nextButton.hidden = total <= 1;

  const bar = el("div", { className: "photo-zoom__bar" }, [
    counter,
    el("div", { className: "photo-zoom__tools" }, [zoomOutButton, zoomInButton, closeButton]),
  ]);
  const dialog = el("dialog", { className: "photo-zoom", attrs: { "aria-label": `Fotos de ${productName}, ampliadas` } }, [stage, bar, previousButton, nextButton]);

  /* ---- Vista ---- */

  /**
   * Aplica la vista actual a la foto.
   * @param {boolean} animated  true para un cambio a saltos (botón, doble toque); false mientras se arrastra o pellizca.
   */
  function render(animated) {
    dialog.dataset.animate = String(animated);
    dialog.dataset.zoomed = String(isZoomed(view));
    image.style.setProperty("transform", `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`);
    zoomOutButton.disabled = !isZoomed(view);
    zoomInButton.disabled = view.scale >= maxScale - 0.001;
  }

  /** Mide el visor, encaja la foto y recalcula hasta dónde se puede ampliar. */
  function measure() {
    if (image.naturalWidth === 0) {
      return;
    }
    const box = stage.getBoundingClientRect();
    const fitted = containRect(box.width, box.height, image.naturalWidth, image.naturalHeight);
    frame = { viewWidth: box.width, viewHeight: box.height, imageWidth: fitted.width, imageHeight: fitted.height };
    image.style.setProperty("inline-size", `${fitted.width}px`);
    image.style.setProperty("block-size", `${fitted.height}px`);
    maxScale = maxScaleFor(frame, image.naturalWidth, window.devicePixelRatio);
    view = clampView(view, frame, maxScale);
    render(false);
  }

  /** @param {number} factor */
  function zoomFromCenter(factor) {
    view = zoomAbout(view, factor, { x: 0, y: 0 }, frame, maxScale);
    render(true);
  }

  /**
   * Pide la versión grande de una foto y, si llega y trae más detalle, la pone
   * en lugar de la de la ficha. Si no existe, no pasa nada: se queda la que hay.
   *
   * Se espera a que esté descargada y descodificada (decode) antes de
   * cambiarla, para que el cambio no deje la foto en blanco un instante.
   * @param {string} source
   */
  function loadLarger(source) {
    if (withoutLargerVersion.has(source)) {
      return;
    }
    const larger = new Image();
    larger.src = zoomPathOf(source);
    larger.decode().then(
      () => {
        const stillShown = !closed && images[current] === source;
        if (!stillShown) {
          return;
        }
        if (larger.naturalWidth > image.naturalWidth) {
          image.src = larger.src;
        } else {
          withoutLargerVersion.add(source);
        }
      },
      () => {
        // No existe o no llegó. Sin conexión no se da por perdida: puede llegar más tarde.
        if (navigator.onLine) {
          withoutLargerVersion.add(source);
        }
      },
    );
  }

  /** @param {number} index */
  function show(index) {
    current = (index + total) % total;
    view = FITTED;
    const source = images[current];
    const caption = options.captions?.[current] ?? "";
    const position = total > 1 ? `${current + 1} / ${total}` : "";

    if (caption !== "") {
      // Con rótulo, la foto se nombra por él: «Head & Shoulders, Hidratación».
      image.alt = `${productName}, ${caption}`;
    } else {
      image.alt = total > 1 ? `${productName}, foto ${current + 1} de ${total}` : productName;
    }
    image.src = source;
    counter.textContent = [caption, position].filter((part) => part !== "").join(" · ");
    render(false);
    loadLarger(source);
  }

  // También salta al llegar la versión grande: misma vista, más margen para ampliar.
  image.addEventListener("load", measure);
  const observer = new ResizeObserver(measure);
  observer.observe(stage);

  /* ---- Gestos ---- */

  /** Dedos (o el ratón) sobre el visor, con su posición medida desde el centro. */
  /** @type {Map<number, Point>} */
  const pointers = new Map();
  /** @type {SingleGesture | null} */
  let gesture = null;
  /** Separación de los dos dedos en el último movimiento de un pellizco. */
  let pinchDistance = 0;
  /** @type {{ time: number, point: Point } | null} */
  let lastTap = null;

  /**
   * Posición de un evento medida desde el centro del visor.
   * @param {{ clientX: number, clientY: number }} event
   * @returns {Point}
   */
  function fromCenter(event) {
    const box = stage.getBoundingClientRect();
    return { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 };
  }

  /**
   * Un toque suelto: el segundo, si llega pronto y cerca, acerca o aleja.
   * @param {Point} point
   * @param {number} time
   */
  function handleTap(point, time) {
    const isSecondTap = lastTap !== null && time - lastTap.time <= DOUBLE_TAP_MS && distanceBetween(point, lastTap.point) <= TAP_SLOP_PX * 2;
    if (!isSecondTap) {
      lastTap = { time, point };
      return;
    }
    lastTap = null;
    view = isZoomed(view) ? FITTED : zoomAbout(view, Math.min(DOUBLE_TAP_SCALE, maxScale), point, frame, maxScale);
    render(true);
  }

  stage.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }
    stage.setPointerCapture(event.pointerId);
    const point = fromCenter(event);
    pointers.set(event.pointerId, point);
    if (pointers.size === 1) {
      gesture = { start: point, travelled: 0, zoomedAtStart: isZoomed(view) };
      return;
    }
    // Segundo dedo: empieza un pellizco, que no es ni un toque ni un deslizamiento.
    gesture = null;
    const [first, second] = [...pointers.values()];
    pinchDistance = distanceBetween(first, second);
  });

  stage.addEventListener("pointermove", (event) => {
    const previous = pointers.get(event.pointerId);
    if (previous === undefined) {
      return;
    }
    const point = fromCenter(event);
    pointers.set(event.pointerId, point);

    if (pointers.size >= 2) {
      const [first, second] = [...pointers.values()];
      const distance = distanceBetween(first, second);
      const middle = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
      if (pinchDistance > 0) {
        view = zoomAbout(view, distance / pinchDistance, middle, frame, maxScale);
      }
      // Mover los dos dedos juntos arrastra la foto: este dedo aporta la mitad del movimiento.
      view = panBy(view, (point.x - previous.x) / 2, (point.y - previous.y) / 2, frame, maxScale);
      pinchDistance = distance;
      render(false);
      return;
    }

    if (gesture !== null) {
      gesture.travelled = Math.max(gesture.travelled, distanceBetween(point, gesture.start));
    }
    if (isZoomed(view)) {
      view = panBy(view, point.x - previous.x, point.y - previous.y, frame, maxScale);
      render(false);
    }
  });

  /** @param {PointerEvent} event */
  function endPointer(event) {
    const point = pointers.get(event.pointerId);
    if (point === undefined) {
      return;
    }
    pointers.delete(event.pointerId);
    pinchDistance = 0;
    const finished = gesture;
    if (pointers.size > 0 || finished === null) {
      return;
    }
    gesture = null;
    if (event.type === "pointercancel") {
      return;
    }

    if (finished.travelled <= TAP_SLOP_PX) {
      handleTap(point, event.timeStamp);
      return;
    }
    // Deslizar con la foto entera pasa a la siguiente o a la anterior.
    const deltaX = point.x - finished.start.x;
    const deltaY = point.y - finished.start.y;
    const isHorizontalSwipe = Math.abs(deltaX) >= SWIPE_THRESHOLD_PX && Math.abs(deltaX) > Math.abs(deltaY);
    if (!finished.zoomedAtStart && total > 1 && isHorizontalSwipe) {
      show(deltaX < 0 ? current + 1 : current - 1);
    }
  }
  stage.addEventListener("pointerup", endPointer);
  stage.addEventListener("pointercancel", endPointer);

  stage.addEventListener("wheel", (event) => {
    event.preventDefault();
    const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * WHEEL_LINE_PX : event.deltaY;
    const sensitivity = event.ctrlKey ? PINCH_WHEEL_SENSITIVITY : WHEEL_SENSITIVITY;
    view = zoomAbout(view, Math.exp(-pixels * sensitivity), fromCenter(event), frame, maxScale);
    render(false);
  }, { passive: false });

  /* ---- Teclado ---- */

  /**
   * Una flecha mueve la foto si está ampliada; si no, pasa de foto (solo las horizontales).
   * @param {number} deltaX
   * @param {number} deltaY
   */
  function arrow(deltaX, deltaY) {
    if (isZoomed(view)) {
      view = panBy(view, deltaX * KEY_PAN_PX, deltaY * KEY_PAN_PX, frame, maxScale);
      render(true);
    } else if (deltaX !== 0 && total > 1) {
      // La flecha derecha mueve la foto ampliada hacia la izquierda; con la foto entera, lleva a la siguiente.
      show(deltaX < 0 ? current + 1 : current - 1);
    }
  }

  dialog.addEventListener("keydown", (event) => {
    switch (event.key) {
      case "+":
      case "=":
        zoomFromCenter(BUTTON_ZOOM_FACTOR);
        break;
      case "-":
        zoomFromCenter(1 / BUTTON_ZOOM_FACTOR);
        break;
      case "0":
        view = FITTED;
        render(true);
        break;
      case "ArrowLeft":
        arrow(1, 0);
        break;
      case "ArrowRight":
        arrow(-1, 0);
        break;
      case "ArrowUp":
        arrow(0, 1);
        break;
      case "ArrowDown":
        arrow(0, -1);
        break;
      default:
        return;
    }
    event.preventDefault();
  });

  /* ---- Abrir y cerrar ---- */

  /**
   * @param {boolean} [fromHistory]  true si lo cierra el botón «atrás»: la entrada del historial ya se consumió.
   */
  function close(fromHistory = false) {
    if (closed) {
      return;
    }
    closed = true;
    window.removeEventListener("popstate", onPopState);
    observer.disconnect();
    if (dialog.open) {
      dialog.close();
    }
    dialog.remove();
    const ownsHistoryEntry = history.state !== null && typeof history.state === "object" && history.state[HISTORY_MARK] === true;
    if (!fromHistory && ownsHistoryEntry) {
      history.back();
    }
    options.onClose?.(current);
  }

  function onPopState() {
    close(true);
  }

  // Escape cierra el <dialog> por su cuenta: aquí se termina de recoger.
  dialog.addEventListener("close", () => close());

  document.body.appendChild(dialog);
  dialog.showModal();
  history.pushState({ ...(history.state ?? {}), [HISTORY_MARK]: true }, "");
  window.addEventListener("popstate", onPopState);
  show(options.index);
}
