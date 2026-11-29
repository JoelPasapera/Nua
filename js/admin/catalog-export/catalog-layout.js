// @ts-check

/**
 * @file Distribución del catálogo en páginas.
 * Responsabilidad única: repartir los productos, agrupados por departamento,
 * en páginas de una rejilla fija, sin dejar un título de sección solo al pie
 * de una página. Funciones puras: se prueban en Node.
 */

/**
 * Formato de página, en píxeles.
 * @typedef {Object} PageSpec
 * @property {string} id
 * @property {number} width
 * @property {number} height
 * @property {number} margin      Margen lateral.
 * @property {number} header      Alto de la cabecera (logo, título).
 * @property {number} footer      Alto del pie (WhatsApp, página).
 * @property {number} columns
 * @property {number} gap         Separación entre tarjetas.
 * @property {number} photo       Alto de la foto dentro de la tarjeta.
 * @property {number} text        Alto del texto bajo la foto.
 * @property {number} section     Alto del título de un departamento.
 * @property {number} fontScale   Multiplicador de los tamaños de letra.
 */

/**
 * @template T
 * @typedef {Object} Group
 * @property {string} title
 * @property {T[]} items
 */

/**
 * @template T
 * @typedef {{ kind: "section", title: string, continued: boolean, x: number, y: number, width: number, height: number }
 *   | { kind: "item", item: T, x: number, y: number, width: number, height: number }} Placement
 */

/**
 * @template T
 * @typedef {Object} LaidOutPage
 * @property {Placement<T>[]} placements
 */

/** A4 vertical a 150 ppp: 3 columnas, nítido al imprimir y liviano para WhatsApp. */
/** @type {Readonly<PageSpec>} */
export const PDF_A4 = Object.freeze({
  id: "pdf", width: 1240, height: 1754, margin: 64, header: 190, footer: 96,
  columns: 3, gap: 24, photo: 236, text: 140, section: 72, fontScale: 1,
});

/** 1080×1350 (4:5): el formato que mejor llena la pantalla en estados y publicaciones. */
/** @type {Readonly<PageSpec>} */
export const SOCIAL_4X5 = Object.freeze({
  id: "imagenes", width: 1080, height: 1350, margin: 48, header: 150, footer: 84,
  columns: 2, gap: 24, photo: 200, text: 130, section: 64, fontScale: 1.05,
});

/**
 * Reparte los grupos en páginas.
 * @template T
 * @param {readonly Group<T>[]} groups
 * @param {PageSpec} spec
 * @returns {LaidOutPage<T>[]}
 */
export function paginate(groups, spec) {
  const cardWidth = (spec.width - spec.margin * 2 - spec.gap * (spec.columns - 1)) / spec.columns;
  const cardHeight = spec.photo + spec.text;
  const top = spec.header;
  const bottom = spec.height - spec.footer;

  /** @type {LaidOutPage<T>[]} */
  const pages = [];
  /** @type {LaidOutPage<T>} */
  let page = { placements: [] };
  let y = top;

  function newPage() {
    pages.push(page);
    page = { placements: [] };
    y = top;
  }

  /**
   * @param {string} title
   * @param {boolean} continued
   */
  function placeSection(title, continued) {
    page.placements.push({ kind: "section", title, continued, x: spec.margin, y, width: spec.width - spec.margin * 2, height: spec.section });
    y += spec.section;
  }

  for (const group of groups) {
    if (group.items.length === 0) {
      continue;
    }
    // El título solo entra si también cabe al menos una fila debajo.
    if (y + spec.section + cardHeight > bottom) {
      newPage();
    }
    placeSection(group.title, false);

    for (let start = 0; start < group.items.length; start += spec.columns) {
      if (y + cardHeight > bottom) {
        newPage();
        placeSection(group.title, true);
      }
      group.items.slice(start, start + spec.columns).forEach((item, column) => {
        page.placements.push({ kind: "item", item, x: spec.margin + column * (cardWidth + spec.gap), y, width: cardWidth, height: cardHeight });
      });
      y += cardHeight + spec.gap;
    }
    y += spec.gap / 2;
  }

  if (page.placements.length > 0) {
    pages.push(page);
  }
  return pages;
}
