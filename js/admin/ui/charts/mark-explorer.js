// @ts-check

/**
 * @file Recorrido de las marcas de un gráfico.
 * Responsabilidad única: que cada barra responda al puntero y al teclado: se
 * resalta, enseña su globo y, con el teclado, se anuncia a los lectores de
 * pantalla.
 *
 * El gráfico entero es una sola parada del tabulador; dentro, las flechas
 * pasan de una marca a otra. Así no hay que pulsar Tab treinta veces para
 * cruzar un gráfico de treinta barras.
 */

/** @typedef {import("./chart-tooltip.js").ChartTooltip} ChartTooltip */

/**
 * Una marca que se puede señalar.
 * @typedef {Object} ExplorableMark
 * @property {Element} hit     Zona que responde al puntero: más grande que la marca, para acertar sin apuntar fino.
 * @property {Element} anchor  La marca en sí: se resalta y el globo se coloca junto a ella.
 * @property {string} value    Lo que vale ("12 visitas").
 * @property {string} label    Lo que es ("lunes 24 de noviembre").
 */

/**
 * @typedef {Object} ExplorerOptions
 * @property {HTMLElement} host               Contenedor enfocable del gráfico.
 * @property {ChartTooltip} tooltip
 * @property {HTMLElement} live               Región que anuncia la marca activa (aria-live).
 * @property {"horizontal" | "vertical"} direction  Cómo están puestas las marcas: en fila o en columna.
 * @property {HTMLElement} scope              Dentro de qué se cierra el globo al tocar fuera (el diálogo).
 * @property {AbortSignal} signal             Al abortarse, el gráfico deja de escuchar.
 * @property {"first" | "last"} [startAt]     Marca que se activa al llegar con el teclado. Por defecto, la primera.
 */

/**
 * @typedef {Object} MarkExplorer
 * @property {(marks: readonly ExplorableMark[]) => void} setMarks
 *   Cambia las marcas (el gráfico se ha vuelto a dibujar).
 */

/**
 * Conecta el puntero y el teclado con las marcas de un gráfico.
 * @param {ExplorerOptions} options
 * @returns {MarkExplorer}
 */
export function createMarkExplorer(options) {
  const { host, tooltip, live, scope, signal } = options;
  /** @type {readonly ExplorableMark[]} */
  let marks = [];
  /** Marca activa, o -1 si ninguna. */
  let active = -1;

  /** @returns {void} */
  function deactivate() {
    if (active === -1) {
      return;
    }
    marks[active]?.anchor.removeAttribute("data-active");
    active = -1;
    tooltip.hide();
  }

  /**
   * @param {number} index
   * @param {boolean} announce  true si se llegó con el teclado.
   * @returns {void}
   */
  function activate(index, announce) {
    if (index === active || index < 0 || index >= marks.length) {
      return;
    }
    deactivate();
    active = index;
    const mark = marks[index];
    mark.anchor.setAttribute("data-active", "true");
    tooltip.show(mark.anchor.getBoundingClientRect(), mark.value, mark.label);
    if (announce) {
      live.textContent = `${mark.label}: ${mark.value}`;
    }
  }

  /** @returns {number} */
  function startIndex() {
    return options.startAt === "last" ? marks.length - 1 : 0;
  }

  host.addEventListener("pointerleave", (event) => {
    // Con el dedo no hay «salir»: el globo se queda hasta que se toca otra cosa.
    if (event.pointerType !== "touch") {
      deactivate();
    }
  }, { signal });

  scope.addEventListener("pointerdown", (event) => {
    if (event.target instanceof Node && !host.contains(event.target)) {
      deactivate();
    }
  }, { signal });

  host.addEventListener("focus", () => {
    // Solo al llegar con el teclado: un clic también da el foco, y ahí manda el puntero.
    if (host.matches(":focus-visible")) {
      activate(startIndex(), true);
    }
  }, { signal });
  host.addEventListener("blur", deactivate, { signal });

  const [backKey, forwardKey] = options.direction === "horizontal" ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
  host.addEventListener("keydown", (event) => {
    /** @type {number | null} */
    let next = null;
    if (event.key === forwardKey) {
      next = active === -1 ? startIndex() : Math.min(marks.length - 1, active + 1);
    } else if (event.key === backKey) {
      next = active === -1 ? startIndex() : Math.max(0, active - 1);
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = marks.length - 1;
    }
    if (next !== null) {
      // Las flechas no deben, además, desplazar el diálogo.
      event.preventDefault();
      activate(next, true);
    }
  }, { signal });

  return {
    setMarks(nextMarks) {
      deactivate();
      marks = nextMarks;
      marks.forEach((mark, index) => {
        mark.hit.addEventListener("pointerenter", () => activate(index, false), { signal });
        mark.hit.addEventListener("pointermove", () => activate(index, false), { signal });
      });
    },
  };
}
