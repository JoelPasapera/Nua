// @ts-check

/**
 * @file Texto en canvas.
 * Responsabilidad única: cortar un texto en líneas que quepan en un ancho,
 * con puntos suspensivos si no cabe en el número de líneas pedido, y esperar
 * a que las fuentes de la tienda estén listas antes de dibujar.
 */

/**
 * @param {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D} ctx  Con la fuente ya puesta.
 * @param {string} text
 * @param {number} maxWidth
 * @param {number} maxLines
 * @returns {string[]}
 */
export function wrapText(ctx, text, maxWidth, maxLines) {
  const words = text.trim().split(/\s+/);
  /** @type {string[]} */
  const lines = [];
  let current = "";

  for (const word of words) {
    const candidate = current === "" ? word : `${current} ${word}`;
    if (ctx.measureText(candidate).width <= maxWidth || current === "") {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current !== "") {
    lines.push(current);
  }

  if (lines.length <= maxLines) {
    return lines;
  }
  // Sobra texto: la última línea visible termina en «…» y se recorta hasta caber.
  const visible = lines.slice(0, maxLines);
  let last = `${visible[maxLines - 1]}…`;
  while (ctx.measureText(last).width > maxWidth && last.length > 1) {
    last = `${last.slice(0, -2).trimEnd()}…`;
  }
  visible[maxLines - 1] = last;
  return visible;
}

/**
 * Espera a que las fuentes del logotipo y la tienda estén cargadas: si no,
 * el canvas dibujaría con la fuente de respaldo del sistema.
 * @returns {Promise<void>}
 */
export async function ensureStoreFonts() {
  await Promise.all([
    document.fonts.load('700 48px "Bricolage Grotesque"'),
    document.fonts.load('800 48px "Bricolage Grotesque"'),
    document.fonts.load('400 24px "Space Mono"'),
    document.fonts.load('700 24px "Space Mono"'),
  ]);
}
