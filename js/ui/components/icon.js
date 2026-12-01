// @ts-check

/**
 * @file Icono dibujado desde código.
 * Responsabilidad única: crear el <svg> de un icono a partir de su trazo
 * (js/lib/icons.js). Es decorativo: el nombre accesible lo pone quien lo usa,
 * en el botón que lo contiene.
 */

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/**
 * @param {string} pathData  Trazo del icono, para un viewBox de 24 × 24.
 * @returns {SVGSVGElement}
 */
export function createIcon(pathData) {
  const svg = document.createElementNS(SVG_NAMESPACE, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG_NAMESPACE, "path");
  path.setAttribute("d", pathData);
  svg.appendChild(path);
  return svg;
}
