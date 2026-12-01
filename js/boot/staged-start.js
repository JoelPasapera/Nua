// @ts-check

/**
 * @file Arranque en dos tiempos.
 * Responsabilidad única: esperar a que la página se haya pintado y, entonces,
 * pedir de una vez todos los módulos que hacen falta.
 *
 * Por qué: el servidor entrega la tienda ya dibujada. En un teléfono modesto,
 * lo que frena no es la red sino el procesador: si mientras el navegador
 * calcula y pinta la página le llegan además decenas de módulos, tiene que
 * atenderlos y el primer pintado se retrasa. Pintando primero, el cliente ve
 * la tienda cuanto antes; pidiendo después todos los módulos juntos (y no por
 * rondas, a medida que cada uno descubre qué importa), responde enseguida.
 */

/** Si el navegador no avisa de que pintó en este tiempo (ms), se sigue igualmente. */
const MAX_WAIT_MS = 3000;

/**
 * Llama a `start` una sola vez, justo después del primer pintado.
 * @param {() => void} start
 * @returns {void}
 */
export function afterFirstPaint(start) {
  let started = false;
  const startOnce = () => {
    if (started) {
      return;
    }
    started = true;
    start();
  };

  // En una pestaña que se abrió en segundo plano no se pinta nada: no hay a qué esperar.
  if (document.visibilityState === "hidden") {
    startOnce();
    return;
  }

  // requestAnimationFrame avisa justo antes de pintar; la tarea que se encola
  // desde ahí se ejecuta con el fotograma ya en pantalla.
  requestAnimationFrame(() => {
    setTimeout(startOnce, 0);
  });
  // Red de seguridad: si la pestaña pasa a segundo plano antes de pintar, o el aviso no llega.
  document.addEventListener("visibilitychange", startOnce, { once: true });
  setTimeout(startOnce, MAX_WAIT_MS);
}

/**
 * Pide de una vez todos los módulos de la lista, para que el navegador no los
 * descubra por rondas. Un navegador que no conoce «modulepreload» ignora la
 * petición y los carga como siempre, a medida que los encuentra.
 * @param {readonly string[]} modules  Rutas desde la raíz del sitio ("js/store-app.js").
 * @returns {void}
 */
export function preloadModules(modules) {
  const probe = document.createElement("link");
  if (!probe.relList.supports("modulepreload")) {
    return;
  }

  const links = document.createDocumentFragment();
  for (const path of modules) {
    const link = document.createElement("link");
    link.rel = "modulepreload";
    // Relativa a la página (document.baseURI): en /p/… y /c/… el servidor pone <base href="/">.
    link.href = path;
    links.appendChild(link);
  }
  document.head.appendChild(links);
}
