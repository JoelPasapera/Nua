// @ts-check

/**
 * @file Elementos SVG para los gráficos del panel.
 * Responsabilidad única: crear nodos SVG de forma declarativa, como hace
 * js/lib/dom.js con los de HTML.
 *
 * La geometría va en atributos (x, y, d…) y el color en clases de la hoja de
 * estilos: así no hace falta ningún estilo en línea, que la política de
 * seguridad de la página (CSP) bloquearía.
 */

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/**
 * Crea un elemento SVG.
 * @template {keyof SVGElementTagNameMap} K
 * @param {K} tag
 * @param {Record<string, string | number>} [attrs]  Atributos (class, x, y, d…).
 * @param {Array<Node | string>} [children]
 * @returns {SVGElementTagNameMap[K]}
 */
export function svgEl(tag, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NAMESPACE, tag);
  for (const [name, value] of Object.entries(attrs)) {
    node.setAttribute(name, String(value));
  }
  node.append(...children);
  return node;
}

/**
 * Trazo de una barra vertical con la punta redondeada y la base recta: la
 * base se apoya en el eje y la punta es la que marca el dato.
 * @param {number} x       Borde izquierdo.
 * @param {number} top     Borde superior (donde llega el dato).
 * @param {number} width
 * @param {number} height
 * @param {number} radius  Radio de las dos esquinas de arriba.
 * @returns {string}  Atributo `d` de un <path>.
 */
export function columnPath(x, top, width, height, radius) {
  const r = Math.max(0, Math.min(radius, width / 2, height));
  const right = x + width;
  const bottom = top + height;
  return [
    `M${x},${bottom}`,
    `V${top + r}`,
    `Q${x},${top} ${x + r},${top}`,
    `H${right - r}`,
    `Q${right},${top} ${right},${top + r}`,
    `V${bottom}`,
    "Z",
  ].join(" ");
}
