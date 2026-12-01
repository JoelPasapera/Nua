// @ts-check

/**
 * @file Pruebas de la geometría de pantalla (js/lib/rects.js): qué parte de un
 * rectángulo queda a la vista y cuánto hay que desplazar para enseñarlo. Es la
 * base con la que el tutorial del panel coloca su foco.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { intersectRects, scrollDeltaToShow, uncoveredBand, withoutTopStrip } from "../js/lib/rects.js";

/** Una barra lateral de 352 × 675 colocada bajo una cabecera de 125 px. */
const SIDEBAR = { top: 125, left: 0, width: 352, height: 675 };

test("intersección: la parte común de dos rectángulos", () => {
  // Una lista mucho más alta que la barra: solo se ve lo que cae dentro de ella.
  const list = { top: -900, left: 15, width: 321, height: 2900 };
  assert.deepEqual(intersectRects(list, SIDEBAR), { top: 125, left: 15, width: 321, height: 675 });

  // Un botón entero dentro de la barra no cambia.
  const button = { top: 300, left: 15, width: 158, height: 36 };
  assert.deepEqual(intersectRects(button, SIDEBAR), button);

  // El orden no importa.
  assert.deepEqual(intersectRects(SIDEBAR, list), intersectRects(list, SIDEBAR));
});

test("intersección: si no se tocan, el resultado no tiene área", () => {
  const below = { top: 900, left: 15, width: 321, height: 60 };
  const result = intersectRects(below, SIDEBAR);
  assert.equal(result.height, 0);

  const beside = { top: 300, left: 400, width: 500, height: 60 };
  assert.equal(intersectRects(beside, SIDEBAR).width, 0);
});

test("franja de arriba: se descuenta lo que tapa una pieza fija", () => {
  assert.deepEqual(withoutTopStrip(SIDEBAR, 142), { top: 267, left: 0, width: 352, height: 533 });
  // Sin franja (o con un valor negativo) queda igual.
  assert.deepEqual(withoutTopStrip(SIDEBAR, 0), SIDEBAR);
  assert.deepEqual(withoutTopStrip(SIDEBAR, -20), SIDEBAR);
  // Una franja mayor que la caja no deja un alto negativo.
  assert.deepEqual(withoutTopStrip(SIDEBAR, 9999), { top: 800, left: 0, width: 352, height: 0 });
});

test("pieza encima: queda el trozo libre", () => {
  const list = { top: 125, left: 15, width: 321, height: 675 };
  const search = { top: 125, left: 0, width: 351, height: 142 };

  // El buscador pegado arriba tapa el comienzo de la lista.
  assert.deepEqual(uncoveredBand(list, search), { top: 267, left: 15, width: 321, height: 533 });

  // Una barra pegada abajo tapa el final.
  const footer = { top: 740, left: 0, width: 351, height: 60 };
  assert.deepEqual(uncoveredBand(list, footer), { top: 125, left: 15, width: 321, height: 615 });

  // Si corta por el medio, gana el trozo más alto.
  const middle = { top: 300, left: 0, width: 351, height: 50 };
  assert.deepEqual(uncoveredBand(list, middle), { top: 350, left: 15, width: 321, height: 450 });
});

test("pieza encima: lo que no pisa al elemento no lo recorta", () => {
  const button = { top: 300, left: 15, width: 158, height: 36 };

  // El buscador en su sitio, más abajo: no se tocan.
  assert.deepEqual(uncoveredBand(button, { top: 480, left: 0, width: 351, height: 142 }), button);
  // Una pieza en otra columna.
  assert.deepEqual(uncoveredBand(button, { top: 280, left: 400, width: 600, height: 100 }), button);
  // Una pieza oculta mide 0 × 0 en la esquina: no cuenta aunque el elemento empiece ahí.
  const corner = { top: -10, left: -10, width: 100, height: 100 };
  assert.deepEqual(uncoveredBand(corner, { top: 0, left: 0, width: 0, height: 0 }), corner);
  // Bordes que solo se tocan no se pisan.
  assert.deepEqual(uncoveredBand(button, { top: 264, left: 0, width: 351, height: 36 }), button);
});

test("pieza encima: si lo tapa entero, no queda alto", () => {
  const button = { top: 140, left: 15, width: 158, height: 36 };
  const cover = { top: 125, left: 0, width: 351, height: 142 };
  assert.equal(uncoveredBand(button, cover).height, 0);
});

test("desplazamiento: lo que cabe se centra", () => {
  const view = { top: 267, left: 0, width: 352, height: 533 };

  // Un botón por debajo del centro: hay que avanzar.
  const low = { top: 700, left: 15, width: 158, height: 36 };
  assert.equal(scrollDeltaToShow(low, view), 718 - 533.5);

  // Uno por encima (incluso fuera de la vista): hay que retroceder.
  const high = { top: -200, left: 15, width: 158, height: 36 };
  assert.equal(scrollDeltaToShow(high, view), -182 - 533.5);

  // Ya centrado: no se mueve.
  const centered = { top: 515.5, left: 15, width: 158, height: 36 };
  assert.equal(scrollDeltaToShow(centered, view), 0);
});

test("desplazamiento: lo que no cabe se alinea por su comienzo", () => {
  const view = { top: 267, left: 0, width: 352, height: 533 };

  // La lista entera (2900 px) desde su primer producto, no desde la mitad.
  const list = { top: 480, left: 15, width: 321, height: 2900 };
  assert.equal(scrollDeltaToShow(list, view), 213);

  // Si ya se había recorrido, vuelve al comienzo.
  const scrolledList = { top: -1500, left: 15, width: 321, height: 2900 };
  assert.equal(scrollDeltaToShow(scrolledList, view), -1767);

  // Justo del alto de la vista todavía cabe: se centra, que aquí es lo mismo que alinear.
  const exact = { top: 300, left: 15, width: 321, height: 533 };
  assert.equal(scrollDeltaToShow(exact, view), 33);
});
