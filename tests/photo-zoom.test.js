// @ts-check

/**
 * @file Pruebas del visor de fotos: la matemática de ampliar y arrastrar
 * (js/lib/pan-zoom.js), los tamaños que guarda el panel de cada foto y la
 * convención de nombres de la versión para ampliar.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { FULL_SIZE, THUMB_SIZE, ZOOM_SIZE, addsDetail } from "../js/admin/image-processor.js";
import { referencedImages } from "../js/admin/catalog-serializer.js";
import { thumbOf, zoomOf } from "../js/admin/image-store.js";
import { IDEAL_SIDE } from "../js/admin/media/photo-advice.js";
import { namedWithOwnBackground, zoomPathOf } from "../js/domain/photo-name.js";
import { FITTED, MIN_SCALE, clampView, isZoomed, maxScaleFor, panBy, zoomAbout } from "../js/lib/pan-zoom.js";
import { makeProduct } from "./fixtures.js";

/** Un teléfono en vertical con una foto cuadrada encajada a lo ancho. */
const PHONE = { viewWidth: 390, viewHeight: 800, imageWidth: 390, imageHeight: 390 };

/**
 * @param {number} actual
 * @param {number} expected
 */
function assertClose(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ≠ ${expected}`);
}

test("la vista nunca deja hueco entre la foto y el borde del visor", () => {
  // Con la foto entera no hay nada que arrastrar.
  assert.deepEqual(panBy(FITTED, 120, -80, PHONE, 4), FITTED);
  assert.equal(isZoomed(FITTED), false);

  // Al doble: la foto mide 780 × 780. A lo ancho sobran 195 px por lado; a lo alto sigue cabiendo (queda centrada).
  const doubled = clampView({ scale: 2, x: 500, y: 300 }, PHONE, 4);
  assert.deepEqual(doubled, { scale: 2, x: 195, y: 0 });
  assert.deepEqual(clampView({ scale: 2, x: -500, y: -300 }, PHONE, 4), { scale: 2, x: -195, y: 0 });

  // Al triple ya sobra también a lo alto: (1170 − 800) / 2 = 185.
  assert.deepEqual(clampView({ scale: 3, x: 0, y: 999 }, PHONE, 4), { scale: 3, x: 0, y: 185 });

  // La escala no baja de «foto entera» ni pasa del máximo.
  assert.equal(clampView({ scale: 0.3, x: 0, y: 0 }, PHONE, 4).scale, MIN_SCALE);
  assert.equal(clampView({ scale: 9, x: 0, y: 0 }, PHONE, 4).scale, 4);
});

test("al ampliar, lo que hay bajo el dedo se queda bajo el dedo", () => {
  // Visor grande para que el límite del borde no intervenga.
  const frame = { viewWidth: 400, viewHeight: 400, imageWidth: 400, imageHeight: 400 };
  const finger = { x: 100, y: -50 };
  const before = { scale: 2, x: 30, y: -20 };
  const after = zoomAbout(before, 1.5, finger, frame, 5);
  assert.equal(after.scale, 3);
  // El punto de la foto bajo el dedo, en coordenadas de la foto, no cambia.
  assertClose((finger.x - after.x) / after.scale, (finger.x - before.x) / before.scale);
  assertClose((finger.y - after.y) / after.scale, (finger.y - before.y) / before.scale);

  // Ampliar desde el centro no desplaza; reducir del todo vuelve a la foto entera y centrada.
  assert.deepEqual(zoomAbout(FITTED, 2, { x: 0, y: 0 }, frame, 5), { scale: 2, x: 0, y: 0 });
  assert.deepEqual(zoomAbout({ scale: 2, x: 150, y: 90 }, 0.1, finger, frame, 5), FITTED);

  // Un factor enorme se queda en el máximo.
  assert.equal(zoomAbout(FITTED, 50, finger, frame, 5).scale, 5);
});

test("se puede ampliar hasta donde la foto tiene detalle, con un mínimo y un tope", () => {
  // Foto de 1600 px a 390 px de ancho en una pantalla que triplica: 1 píxel de foto = 1 de pantalla a 1,37×; se deja llegar al doble.
  assertClose(maxScaleFor(PHONE, 1600, 3), (1600 / (390 * 3)) * 2);
  // Una foto pequeña (800 px) se deja ampliar igualmente: 2,5×.
  assert.equal(maxScaleFor(PHONE, 800, 3), 2.5);
  // Una foto enorme en un monitor corriente no pasa del tope.
  assert.equal(maxScaleFor({ viewWidth: 1200, viewHeight: 800, imageWidth: 800, imageHeight: 800 }, 6000, 1), 5);
  // Antes de conocer las medidas, el mínimo.
  assert.equal(maxScaleFor({ viewWidth: 0, viewHeight: 0, imageWidth: 0, imageHeight: 0 }, 0, 2), 2.5);
});

test("el panel guarda de cada foto la miniatura, la de la ficha y, si da para ello, la de ampliar", () => {
  assert.deepEqual([THUMB_SIZE, FULL_SIZE, ZOOM_SIZE], [480, 800, 1600]);
  // Lo que se recomienda subir es lo que aprovecha la versión para ampliar.
  assert.equal(IDEAL_SIDE, ZOOM_SIZE);

  // De un original de 3000 px sale una versión para ampliar; de uno de 800 o menos, no (sería la misma foto).
  assert.equal(addsDetail({ width: 1600, height: 1600 }, { width: 800, height: 800 }), true);
  assert.equal(addsDetail({ width: 1080, height: 607 }, { width: 800, height: 450 }), true);
  assert.equal(addsDetail({ width: 800, height: 475 }, { width: 800, height: 475 }), false);
  assert.equal(addsDetail({ width: 183, height: 229 }, { width: 183, height: 229 }), false);

  // Nombres: la miniatura y la versión para ampliar se deducen de la foto, también con la marca de fondo.
  assert.equal(zoomPathOf("assets/productos/p041/k3x9.webp"), "assets/productos/p041/k3x9-max.webp");
  assert.equal(zoomOf("assets/productos/p041/k3x9.fondo.webp"), "assets/productos/p041/k3x9.fondo-max.webp");
  assert.equal(thumbOf("assets/productos/p041/k3x9.fondo.webp"), "assets/productos/p041/k3x9.fondo-min.webp");
  assert.equal(namedWithOwnBackground("assets/productos/p041/k3x9.fondo-max.webp"), true);

  // Al publicar, las tres cuentan como «en uso»: se suben si son nuevas y no se borran por huérfanas.
  const product = makeProduct({
    id: "p001",
    images: ["assets/productos/a/1.fondo.webp"],
    variants: [{ id: "v", label: "Única", image: "assets/productos/a/2.webp" }],
  });
  assert.deepEqual([...referencedImages([product])].sort(), [
    "assets/productos/a/1.fondo-max.webp",
    "assets/productos/a/1.fondo-min.webp",
    "assets/productos/a/1.fondo.webp",
    "assets/productos/a/2-max.webp",
    "assets/productos/a/2-min.webp",
    "assets/productos/a/2.webp",
  ]);
});

test("la ficha abre el visor y el visor deja la ficha como estaba", () => {
  /** @param {string} path */
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

  const gallery = read("js/ui/components/gallery.js");
  // La foto sigue siendo lo primero de su recuadro (lo necesita photo-frame.css); la lupa va detrás.
  assert.ok(gallery.includes("stage.replaceChildren(image, zoomButton);"));
  assert.ok(gallery.includes('"aria-label": "Ampliar la foto"'));

  const viewer = read("js/ui/components/photo-zoom.js");
  // Pide la versión grande y, si no existe, se queda con la de la ficha (no hay manejador de error que rompa nada).
  assert.ok(viewer.includes("larger.src = zoomPathOf(source);"));
  // «Atrás» cierra el visor: añade una entrada al historial y la retira al cerrarse.
  assert.ok(viewer.includes("history.pushState("));
  assert.ok(viewer.includes('window.addEventListener("popstate", onPopState);'));
  assert.ok(viewer.includes("history.back();"));

  // La hoja del visor está enlazada, y los gestos no los interpreta el navegador.
  assert.ok(read("index.html").includes('<link rel="stylesheet" href="css/components/photo-zoom.css">'));
  assert.match(read("css/components/photo-zoom.css"), /\.photo-zoom__stage \{[^}]*touch-action: none;/s);
});
