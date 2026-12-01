// @ts-check

/**
 * @file Pruebas del tratamiento de las fotos de producto: cómo se reconoce una
 * foto con fondo propio (afiche, foto de estudio) frente a un recorte, la
 * geometría con la que se llena su recuadro sin recortarla (DESIGN.md) y los
 * consejos que da el panel al subir una foto pequeña o que no es cuadrada.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { borderSummary } from "../js/lib/border-color.js";
import { containRect, extensionCell, extensionRect, squareExtensionSize } from "../js/lib/photo-fit.js";
import { FULL_SIZE } from "../js/admin/image-processor.js";
import { thumbOf } from "../js/admin/image-store.js";
import { namedWithOwnBackground, photoFileName } from "../js/domain/photo-name.js";
import { productCardHtml } from "../server/store-markup.js";
import { makeProduct } from "./fixtures.js";
import { IDEAL_SIDE, SHARP_SIDE, photoIssues, uploadNotices } from "../js/admin/media/photo-advice.js";

/**
 * Imagen de prueba de 8 × 8 píxeles.
 * @param {(x: number, y: number) => number[]} pixel  Devuelve [rojo, verde, azul, alfa].
 * @returns {Uint8ClampedArray}
 */
function image8(pixel) {
  const size = 8;
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      data.set(pixel(x, y), (y * size + x) * 4);
    }
  }
  return data;
}

/**
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
function isBorder(x, y) {
  return x === 0 || y === 0 || x === 7 || y === 7;
}

test("el borde dice si la foto trae fondo propio o es un recorte", () => {
  // Foto de estudio: blanco con algo de ruido de JPEG y el producto al centro.
  const studio = borderSummary(image8((x, y) => (isBorder(x, y) ? [250 + ((x + y) % 5), 252, 249, 255] : [20, 60, 200, 255])), 8, 8);
  assert.equal(studio?.opaque, true);
  assert.match(studio?.color ?? "", /^#f[a-f0-9]{5}$/);

  // Afiche: borde opaco y variado (un degradado). También es fondo propio.
  const poster = borderSummary(image8((x) => [x * 30, 100, 255 - x * 30, 255]), 8, 8);
  assert.equal(poster?.opaque, true);

  // Recorte: borde transparente (los renders del catálogo).
  const cutout = borderSummary(image8((x, y) => (isBorder(x, y) ? [0, 0, 0, 0] : [20, 60, 200, 255])), 8, 8);
  assert.equal(cutout?.opaque, false);

  // Un solo píxel transparente en el borde basta para tratarla como recorte.
  const almost = borderSummary(image8((x, y) => (x === 3 && y === 0 ? [255, 255, 255, 0] : [255, 255, 255, 255])), 8, 8);
  assert.equal(almost?.opaque, false);

  // El interior no cuenta: un producto con huecos transparentes sobre fondo opaco sigue siendo «con fondo».
  const hollow = borderSummary(image8((x, y) => (isBorder(x, y) ? [255, 255, 255, 255] : [0, 0, 0, 0])), 8, 8);
  assert.deepEqual(hollow, { opaque: true, color: "#ffffff" });

  // Muestras inservibles.
  assert.equal(borderSummary(new Uint8ClampedArray(4), 1, 1), null);
  assert.equal(borderSummary(new Uint8ClampedArray(16), 8, 8), null);
});

test("una foto se encaja entera y centrada, sin deformarse", () => {
  // Afiche apaisado (800 × 475) en un recuadro cuadrado: bandas arriba y abajo.
  const wide = containRect(240, 240, 800, 475);
  assert.equal(wide.width, 240);
  assert.equal(Math.round(wide.height), 143);
  assert.equal(wide.x, 0);
  assert.equal(Math.round(wide.y * 2 + wide.height), 240);

  // Foto de estudio vertical (600 × 800): bandas a los lados.
  const tall = containRect(240, 240, 600, 800);
  assert.deepEqual(tall, { x: 30, y: 0, width: 180, height: 240 });

  // Cuadrada en recuadro cuadrado: lo llena exacto.
  assert.deepEqual(containRect(240, 240, 1080, 1080), { x: 0, y: 0, width: 240, height: 240 });

  // El mismo afiche en la banda ancha de la tarjeta del celular casi la llena.
  const band = containRect(343, 232, 800, 475);
  assert.equal(band.width, 343);
  assert.ok(band.height > 200 && band.height < 232);

  assert.deepEqual(containRect(240, 240, 0, 0), { x: 0, y: 0, width: 0, height: 0 });
});

test("la celda de la prolongación tiene la proporción de la foto", () => {
  /**
   * Error relativo entre la proporción de la celda y la de la foto.
   * @param {number} width
   * @param {number} height
   * @returns {number}
   */
  const mismatch = (width, height) => {
    const cell = extensionCell(width, height);
    assert.ok(Number.isInteger(cell.width) && Number.isInteger(cell.height));
    assert.ok(Math.max(cell.width, cell.height) >= 16 && Math.max(cell.width, cell.height) <= 28);
    return Math.abs(cell.width / cell.height - width / height) / (width / height);
  };

  // Formatos habituales: cuadrado, 4:5 de Instagram, 3:4, apaisados y las fotos reales del catálogo.
  for (const [width, height] of [[1080, 1080], [1080, 1350], [600, 800], [800, 475], [1200, 630], [1920, 1080], [183, 229], [800, 600]]) {
    assert.ok(mismatch(width, height) < 0.02, `${width}×${height}: ${mismatch(width, height)}`);
  }
  assert.deepEqual(extensionCell(1080, 1080), { width: 16, height: 16 });
  // Una tira muy alargada conserva al menos dos píxeles de lado menor.
  assert.ok(extensionCell(3000, 100).height >= 2);
  assert.ok(extensionCell(100, 3000).width >= 2);
});

test("la prolongación se coloca con su celda central justo debajo de la foto", () => {
  // Afiche apaisado en recuadro cuadrado.
  const photo = containRect(240, 240, 800, 475);
  const around = extensionRect(240, 240, 800, 475);
  assert.equal(around.width, photo.width * 3);
  assert.equal(around.height, photo.height * 3);
  // Celda central = la foto.
  assert.equal(around.x + around.width / 3, photo.x);
  assert.equal(around.y + around.height / 3, photo.y);
  // Las celdas de arriba y de abajo cubren las bandas enteras (llegan más allá del recuadro).
  assert.ok(around.y <= 0);
  assert.ok(around.y + around.height >= 240);

  // Foto vertical: las celdas de los lados cubren las bandas laterales.
  const sides = extensionRect(343, 232, 600, 800);
  assert.ok(sides.x <= 0);
  assert.ok(sides.x + sides.width >= 343);

  // En una caja cuadrada (las estampas) el tamaño se da en porcentajes de la caja.
  assert.deepEqual(squareExtensionSize(1080, 1080), { width: 300, height: 300 });
  assert.deepEqual(squareExtensionSize(600, 800), { width: 225, height: 300 });
  const banner = squareExtensionSize(800, 475);
  assert.equal(banner.width, 300);
  assert.equal(Math.round(banner.height), 178);
});

test("la tienda marca los recuadros que pueden llenarse y la hoja de estilos sabe pintarlos", () => {
  /** @param {string} path */
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

  // El escenario de la galería es un recuadro de foto, con la marca que busca photo-backdrop.js.
  assert.ok(read("js/ui/components/gallery.js").includes('dataset: { photoFrame: "" }'));
  assert.ok(read("js/ui/components/photo-backdrop.js").includes('const FRAME_SELECTOR = "[data-photo-frame]";'));
  // La tarjeta que escribe el servidor lleva la misma marca de recuadro que la del navegador.
  assert.ok(read("server/store-markup.js").includes('"data-photo-frame": ""'));

  // La hoja del recuadro la cargan la tienda y el panel, que muestra la foto como la verá el cliente.
  for (const page of ["index.html", "admin.html"]) {
    assert.ok(read(page).includes('<link rel="stylesheet" href="css/components/photo-frame.css">'), page);
  }
  const shared = read("css/components/photo-frame.css");
  // El recuadro mide siempre lo mismo: un bloque le da el tamaño y la foto lo cubre entero.
  assert.match(shared, /\[data-photo-frame\]::after \{[^}]*aspect-ratio: 1;/s);
  assert.match(shared, /\[data-photo-frame\] > \.product-img \{[^}]*position: absolute;[^}]*inset: 0;[^}]*padding: inherit;/s);
  // Pasar a sangre solo quita el relleno de la foto: su caja no se mueve y la página no salta.
  assert.match(shared, /\[data-photo-frame\] > \.product-img\[data-photo-bleed="true"\] \{\s*padding: 0;\s*\}/s);
  // Capa de prolongación: el triple del recuadro, con la imagen encajada entera.
  assert.match(shared, /\[data-photo-backing="true"\]::before \{[^}]*inset: -100%;[^}]*background: var\(--photo-ext, none\) center \/ contain no-repeat;/s);
  // Nunca se recorta una foto: ni en su recuadro ni en las estampas del buscador y del escaparate.
  for (const sheet of ["photo-frame.css", "catalog.css", "product-card.css", "product-detail.css", "gallery.css", "showcase.css", "search.css", "cart.css"]) {
    assert.equal(read(`css/components/${sheet}`).includes("object-fit: cover"), false, sheet);
  }
});

test("el panel aconseja al subir una foto pequeña o que no llenará el recuadro, sin rechazarla", () => {
  // Las tres fotos reales de la tienda: la pequeña, la de estudio (vertical) y el afiche (apaisado).
  assert.deepEqual(photoIssues({ width: 183, height: 229, opaque: true }), { small: true, notSquare: false });
  assert.deepEqual(photoIssues({ width: 600, height: 800, opaque: true }), { small: false, notSquare: true });
  assert.deepEqual(photoIssues({ width: 800, height: 475, opaque: true }), { small: false, notSquare: true });

  // Lo recomendado, y lo que se le parece, no genera avisos: cuadrada y afiche 4:5.
  assert.deepEqual(photoIssues({ width: IDEAL_SIDE, height: IDEAL_SIDE, opaque: true }), { small: false, notSquare: false });
  assert.deepEqual(photoIssues({ width: 1080, height: 1350, opaque: true }), { small: false, notSquare: false });
  assert.deepEqual(photoIssues({ width: SHARP_SIDE, height: SHARP_SIDE, opaque: true }), { small: false, notSquare: false });
  // Un recorte no tiene que ser cuadrado (va sobre el papel), pero sí nítido.
  assert.deepEqual(photoIssues({ width: 1600, height: 700, opaque: false }), { small: false, notSquare: false });
  assert.deepEqual(photoIssues({ width: 300, height: 300, opaque: false }), { small: true, notSquare: false });

  // Sin nada que decir, no hay avisos.
  assert.deepEqual(uploadNotices([{ name: "cuadrada.jpg", facts: { width: 1080, height: 1080, opaque: true } }]), []);

  // Un aviso por motivo: el de la foto pequeña avisa (se verá mal); el de la proporción solo informa.
  const notices = uploadNotices([
    { name: "prestobarba.webp", facts: { width: 183, height: 229, opaque: true } },
    { name: "afiche.jpg", facts: { width: 800, height: 475, opaque: true } },
  ]);
  assert.deepEqual(notices.map((notice) => notice.tone), ["warning", "neutral"]);
  assert.equal(notices[0].message, "«prestobarba.webp» mide 183 × 229 px y se verá borrosa. Sube fotos de 800 px o más; lo ideal es 1600 × 1600.");
  assert.equal(
    notices[1].message,
    "«afiche.jpg» no es cuadrada (800 × 475 px): se mostrará entera y el recuadro se completará con el fondo de la propia foto. Para que lo llene sola, súbela cuadrada: 1600 × 1600 px.",
  );

  // Muchas a la vez: sigue siendo un solo aviso, que nombra dos y cuenta el resto.
  const banner = { width: 1200, height: 628, opaque: true };
  const many = uploadNotices(["a.jpg", "b.jpg", "c.jpg", "d.jpg"].map((name) => ({ name, facts: banner })));
  assert.equal(many.length, 1);
  assert.ok(many[0].message.startsWith("«a.jpg», «b.jpg» y 2 más no son cuadradas: "));
  const two = uploadNotices(["a.jpg", "b.jpg"].map((name) => ({ name, facts: { width: 200, height: 200, opaque: false } })));
  assert.equal(two[0].message, "«a.jpg» y «b.jpg» son pequeñas y se verán borrosas. Sube fotos de 800 px o más; lo ideal es 1600 × 1600.");
});

test("el panel sabe cómo era la foto original y la enseña como la verá el cliente", () => {
  /** @param {string} path */
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

  // El lado «nítido» del consejo es el tamaño al que el panel guarda la foto de la ficha.
  assert.equal(SHARP_SIDE, FULL_SIZE);

  // El worker mide la foto antes de reducirla, con la misma regla de borde que usa la tienda.
  const worker = read("js/admin/image-worker.js");
  assert.ok(worker.includes('import { borderSummary } from "../lib/border-color.js";'));
  assert.ok(worker.includes("worker.postMessage({ id: request.id, ok: true, outputs, source });"));

  // El gestor de fotos pinta cada foto en un recuadro como los de la tienda y avisa al terminar de subirlas.
  const manager = read("js/admin/ui/image-manager.js");
  assert.ok(manager.includes('el("span", { className: "image-tile__frame", dataset: { photoFrame: "" } }, [photo])'));
  assert.ok(manager.includes("watchPhotoBackdrop(photo);"));
  assert.ok(manager.includes("for (const notice of uploadNotices(uploaded)) {"));
});

test("el nombre de una foto con fondo lo dice, y el servidor y la tienda la marcan sin esperar a que cargue", () => {
  /** @param {string} path */
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

  // El panel nombra así las fotos nuevas; la miniatura conserva la marca.
  assert.equal(photoFileName("k3x9", "webp", true), "k3x9.fondo.webp");
  assert.equal(photoFileName("k3x9", "webp", false), "k3x9.webp");
  assert.equal(thumbOf("assets/productos/p041/k3x9.fondo.webp"), "assets/productos/p041/k3x9.fondo-min.webp");
  assert.ok(read("js/admin/ui/image-manager.js").includes("photoFileName(randomSuffix(), result.extension, result.source.opaque)"));

  for (const marked of [
    "assets/productos/p041/k3x9.fondo.webp",
    "assets/productos/p041/k3x9.fondo-min.webp",
    "https://tienda.pe/assets/productos/a/b.FONDO.png?v=2",
    "b.fondo.jpg#arriba",
  ]) {
    assert.equal(namedWithOwnBackground(marked), true, marked);
  }
  // Solo cuenta la marca completa, justo antes de la extensión: ni una carpeta ni un nombre parecido.
  for (const plain of [
    "assets/productos/jabon/lavanda.webp",
    "assets/productos/jabon/lavanda-min.webp",
    "assets/productos/fondo/a.webp",
    "assets/productos/x/fondo.webp",
    "assets/productos/a.fondo/b.webp",
    "assets/productos/x/a.fondos.webp",
    "assets/productos/x/sin-fondo.webp",
    "",
  ]) {
    assert.equal(namedWithOwnBackground(plain), false, plain);
  }

  // El servidor escribe la marca en la foto: ocupa su recuadro desde el primer pintado, sin JavaScript.
  const options = /** @type {const} */ ({ categoryName: "Shampoo", photoLoading: "first" });
  const poster = productCardHtml(makeProduct({ id: "p041", thumbnail: "assets/productos/p041/k3x9.fondo-min.webp" }), options);
  assert.match(poster, /<img class="product-img" src="assets\/productos\/p041\/k3x9\.fondo-min\.webp"[^>]* data-photo-bleed="true">/);
  const cutout = productCardHtml(makeProduct({ id: "p001", thumbnail: "assets/productos/jabon/lavanda-min.webp" }), options);
  assert.equal(cutout.includes("data-photo-bleed"), false);

  // La tienda escribe la misma marca al crear la imagen, y la hoja de estilos la entiende antes de cargarla.
  assert.ok(read("js/ui/components/product-image.js").includes('dataset: namedWithOwnBackground(src) ? { photoBleed: "true" } : {},'));
  assert.ok(read("css/components/photo-frame.css").includes(':is([data-photo-backing="true"], [data-photo-frame]:has(> .product-img[data-photo-bleed="true"]:first-child)) {'));
});

test("una foto solo se mira cuando hace falta, y en los ratos libres del navegador", async () => {
  const { fillsFrameAlone } = await import("../js/ui/components/photo-backdrop.js");
  const { createIdleQueue } = await import("../js/lib/idle-queue.js");

  // Cuadrada y con fondo propio (lo que guarda el panel de una foto bien preparada): no hay nada que mirar.
  assert.equal(fillsFrameAlone("assets/productos/p041/k3x9.fondo.webp", 800, 800), true);
  assert.equal(fillsFrameAlone("assets/productos/p041/k3x9.fondo-min.webp", 480, 479), true, "un píxel de redondeo no cuenta");
  // Un afiche apaisado o vertical necesita que se le pinte lo que sobra: hay que mirarlo.
  assert.equal(fillsFrameAlone("assets/productos/p041/k3x9.fondo.webp", 800, 419), false);
  assert.equal(fillsFrameAlone("assets/productos/p041/k3x9.fondo.webp", 640, 800), false);
  // Sin la marca en el nombre no se sabe si es un recorte: hay que mirarla.
  assert.equal(fillsFrameAlone("assets/productos/jabon/lavanda.webp", 800, 800), false);
  // Una foto que no cargó no llena nada.
  assert.equal(fillsFrameAlone("assets/productos/p041/k3x9.fondo.webp", 0, 0), false);

  // La cola: un planificador de prueba entrega los turnos a mano.
  /** @type {Array<(turn: { timeRemaining: () => number }) => void>} */
  const turns = [];
  const queue = createIdleQueue((run) => {
    turns.push(run);
  });
  /** @type {string[]} */
  const done = [];
  queue.push(() => done.push("a"));
  queue.push(() => {
    throw new Error("falla a propósito");
  });
  queue.push(() => done.push("c"));
  queue.push(() => done.push("d"));
  // Nada se ejecuta al añadirlo, y solo se pide un turno aunque haya varias tareas.
  assert.deepEqual(done, []);
  assert.equal(turns.length, 1);
  assert.equal(queue.size(), 4);

  // Sin tiempo de sobra: una tarea por turno, en orden, y se pide el siguiente.
  const noTime = { timeRemaining: () => 0 };
  /** @type {(turn: { timeRemaining: () => number }) => void} */ (turns.shift())(noTime);
  assert.deepEqual(done, ["a"]);
  assert.equal(turns.length, 1);

  // Con tiempo: sigue con las demás; la que falla no detiene a las que van detrás.
  const originalError = console.error;
  console.error = () => {};
  try {
    /** @type {(turn: { timeRemaining: () => number }) => void} */ (turns.shift())({ timeRemaining: () => 10 });
  } finally {
    console.error = originalError;
  }
  assert.deepEqual(done, ["a", "c", "d"]);
  assert.equal(queue.size(), 0);
  assert.equal(turns.length, 0, "con la cola vacía no se piden más turnos");

  // Una tarea añadida después vuelve a pedir turno.
  queue.push(() => done.push("e"));
  assert.equal(turns.length, 1);

  // La tienda nunca mira una foto mientras se crea: lo deja para un rato libre.
  const backdrop = readFileSync(new URL("../js/ui/components/photo-backdrop.js", import.meta.url), "utf8");
  assert.ok(backdrop.includes("pending.push(() => {"));
  assert.ok(backdrop.includes("if (knownLookOf(image) !== null) {"));
});
