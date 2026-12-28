// @ts-check

/**
 * @file Distribución del catálogo en páginas.
 * Responsabilidad única: repartir los productos, agrupados por departamento,
 * en páginas de una rejilla fija, sin dejar un título de sección solo al pie
 * de una página. Funciones puras: se prueban en Node.
 *
 * Un producto puede ir de dos maneras:
 *   - como una tarjeta más de la rejilla, o
 *   - como una «familia»: una fila entera con su tarjeta a la izquierda y, a su
 *     lado, una celda por cada miembro (cada tipo, con su foto y su nombre).
 * Quién es familia y cuántos miembros tiene lo dice quien llama (`familyOf`);
 * aquí solo se reparte el sitio.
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
 * @property {number} familyColumns     Celdas por fila, como mucho, en el panel de una familia.
 * @property {number} familyMinColumns  Celdas por fila, como poco: con pocos miembros las celdas son más
 *   grandes (hay sitio), pero nunca más anchas que repartiendo el panel entre estas.
 * @property {number} familyGap      Separación entre esas celdas.
 * @property {number} familyLabel    Alto del rótulo bajo la foto de cada celda (el nombre, hasta tres líneas).
 * @property {number} familyPrice    Alto de la línea de más que lleva el rótulo cuando cada celda dice su precio.
 */

/**
 * @template T
 * @typedef {Object} Group
 * @property {string} title
 * @property {T[]} items
 */

/**
 * Cómo es la familia de un producto, en lo que toca a repartir el sitio.
 * @typedef {Object} FamilyShape
 * @property {number} members  Cuántos miembros enseña (una celda cada uno).
 * @property {boolean} priced  Cada celda dice además su precio: su rótulo lleva una línea más.
 */

/**
 * Una caja en la página, en píxeles.
 * @typedef {Object} Box
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 */

/**
 * Celda de un miembro de una familia: su foto (cuadrada, arriba) y su rótulo.
 * @typedef {Object} FamilyCell
 * @property {number} member  Posición del miembro entre los que enseña la familia (desde 0).
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 */

/**
 * @template T
 * @typedef {{ kind: "section", title: string, continued: boolean, x: number, y: number, width: number, height: number }
 *   | { kind: "item", item: T, x: number, y: number, width: number, height: number }
 *   | { kind: "family", item: T, first: boolean, card: Box, cells: FamilyCell[], x: number, y: number, width: number, height: number }} Placement
 *   family: `first` es false en las partes que continúan en otra página (una familia con más
 *   miembros de los que caben en una); `card` es la columna de la izquierda (la tarjeta del
 *   producto o, al continuar, su nombre).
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
  familyColumns: 5, familyMinColumns: 3, familyGap: 14, familyLabel: 70, familyPrice: 21,
});

/** 1080×1350 (4:5): el formato que mejor llena la pantalla en estados y publicaciones. */
/** @type {Readonly<PageSpec>} */
export const SOCIAL_4X5 = Object.freeze({
  id: "imagenes", width: 1080, height: 1350, margin: 48, header: 150, footer: 84,
  columns: 2, gap: 24, photo: 200, text: 130, section: 64, fontScale: 1.05,
  familyColumns: 3, familyMinColumns: 2, familyGap: 14, familyLabel: 72, familyPrice: 23,
});

/**
 * Medidas del panel de una familia: lo que queda a la derecha de su tarjeta.
 * @typedef {Object} FamilyGeometry
 * @property {number} panelX      Borde izquierdo del panel.
 * @property {number} columns     Celdas por fila.
 * @property {number} cellWidth   Ancho de cada celda (y lado de su foto, que es cuadrada).
 * @property {number} cellHeight  Alto de cada celda: la foto y, debajo, el rótulo.
 */

/**
 * Cómo se reparte el panel de una familia. Con muchos miembros, las celdas son
 * pequeñas para que quepan más por fila; con pocos sobra sitio, y las fotos
 * crecen hasta igualar la de la tarjeta (nunca más: desentonarían a su lado).
 * @param {PageSpec} spec
 * @param {number} cardWidth
 * @param {FamilyShape} shape
 * @returns {FamilyGeometry}
 */
function familyGeometry(spec, cardWidth, shape) {
  const contentWidth = spec.width - spec.margin * 2;
  const panelWidth = contentWidth - cardWidth - spec.gap;
  const columns = Math.min(spec.familyColumns, Math.max(spec.familyMinColumns, shape.members));
  const evenShare = (panelWidth - spec.familyGap * (columns - 1)) / columns;
  const cellWidth = Math.min(spec.photo, evenShare);
  const labelHeight = spec.familyLabel + (shape.priced ? spec.familyPrice : 0);
  return {
    panelX: spec.margin + cardWidth + spec.gap,
    columns,
    cellWidth,
    cellHeight: cellWidth + labelHeight,
  };
}

/**
 * Alto de un panel con tantas filas de celdas.
 * @param {number} rows
 * @param {FamilyGeometry} geometry
 * @param {PageSpec} spec
 * @returns {number}
 */
function panelHeight(rows, geometry, spec) {
  return rows * geometry.cellHeight + Math.max(0, rows - 1) * spec.familyGap;
}

/**
 * Cuántas filas de celdas caben en un alto.
 * @param {number} room
 * @param {FamilyGeometry} geometry
 * @param {PageSpec} spec
 * @returns {number}
 */
function rowsThatFit(room, geometry, spec) {
  return Math.max(0, Math.floor((room + spec.familyGap) / (geometry.cellHeight + spec.familyGap)));
}

/**
 * Reparte los grupos en páginas.
 * @template T
 * @param {readonly Group<T>[]} groups
 * @param {PageSpec} spec
 * @param {(item: T) => FamilyShape | null} [familyOf]
 *   La familia de un producto, o null (lo habitual) si va como una tarjeta más.
 * @returns {LaidOutPage<T>[]}
 */
export function paginate(groups, spec, familyOf = () => null) {
  const cardWidth = (spec.width - spec.margin * 2 - spec.gap * (spec.columns - 1)) / spec.columns;
  const cardHeight = spec.photo + spec.text;
  const top = spec.header;
  const bottom = spec.height - spec.footer;
  const contentWidth = spec.width - spec.margin * 2;
  // Una familia necesita sitio a la derecha de su tarjeta: con una sola columna no lo hay.
  const familiesFit = spec.columns > 1;

  /** @type {LaidOutPage<T>[]} */
  const pages = [];
  /** @type {LaidOutPage<T>} */
  let page = { placements: [] };
  let y = top;

  function newPage() {
    if (page.placements.length > 0) {
      pages.push(page);
    }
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

  /**
   * Pasa a la página siguiente en mitad de un grupo y repite allí su título.
   * Si lo último de la página que se deja era ese mismo título (nada del grupo
   * llegó a caber debajo), el título se muda entero a la nueva: ni queda
   * huérfano al pie, ni sale como «continuación» de algo que no había empezado.
   * @param {string} groupTitle
   */
  function breakPage(groupTitle) {
    const last = page.placements[page.placements.length - 1];
    let continued = true;
    if (last !== undefined && last.kind === "section") {
      page.placements.pop();
      continued = last.continued;
    }
    newPage();
    placeSection(groupTitle, continued);
  }

  /**
   * Coloca una fila de tarjetas (hasta `columns`), en otra página si en esta ya no cabe.
   * @param {readonly T[]} row
   * @param {string} groupTitle
   */
  function placeRow(row, groupTitle) {
    if (row.length === 0) {
      return;
    }
    if (y + cardHeight > bottom) {
      breakPage(groupTitle);
    }
    row.forEach((item, column) => {
      page.placements.push({ kind: "item", item, x: spec.margin + column * (cardWidth + spec.gap), y, width: cardWidth, height: cardHeight });
    });
    y += cardHeight + spec.gap;
  }

  /**
   * Coloca una familia: su tarjeta y, a la derecha, una celda por miembro.
   *
   * Si entera cabe en una página, no se parte: salta a la siguiente si en esta
   * no hay sitio. Si tiene más miembros de los que caben en una página, habrá
   * que partirla y continúa en la otra; entonces empieza aquí solo si cabe una
   * parte que valga la pena, y si no, en una página nueva, para que su foto
   * vaya con el mayor número posible de sus miembros.
   *
   * @param {T} item
   * @param {FamilyShape} shape
   * @param {string} groupTitle
   */
  function placeFamily(item, shape, groupTitle) {
    const members = shape.members;
    const family = familyGeometry(spec, cardWidth, shape);
    const totalRows = Math.ceil(members / family.columns);
    const wholeHeight = Math.max(cardHeight, panelHeight(totalRows, family, spec));
    const freshPageRoom = bottom - top - spec.section;

    if (wholeHeight <= freshPageRoom) {
      // Entera cabe en una página nueva: si en lo que queda de esta no, se pasa de página antes que partirla.
      if (y + wholeHeight > bottom) {
        breakPage(groupTitle);
      }
    } else {
      // Hay que partirla. «Valer la pena» es llevar aquí al menos la mitad de las filas que
      // entrarían en una página nueva: tres tipos sueltos al pie y once en la otra no lo vale.
      const cardFitsHere = y + cardHeight <= bottom;
      const rowsHere = cardFitsHere ? rowsThatFit(bottom - y, family, spec) : 0;
      const rowsOnFreshPage = rowsThatFit(freshPageRoom, family, spec);
      if (rowsHere * 2 < rowsOnFreshPage) {
        breakPage(groupTitle);
      }
    }

    let placed = 0;
    let first = true;
    while (placed < members) {
      // La primera parte lleva la tarjeta entera; cualquiera necesita al menos una fila de celdas.
      const minHeight = first ? cardHeight : family.cellHeight;
      if (y + minHeight > bottom) {
        breakPage(groupTitle);
      }

      const rowsLeft = Math.ceil((members - placed) / family.columns);
      const rows = Math.min(Math.max(1, rowsThatFit(bottom - y, family, spec)), rowsLeft);
      const count = Math.min(members - placed, rows * family.columns);
      const height = Math.max(first ? cardHeight : 0, panelHeight(rows, family, spec));

      /** @type {FamilyCell[]} */
      const cells = [];
      for (let index = 0; index < count; index += 1) {
        const column = index % family.columns;
        const row = Math.floor(index / family.columns);
        cells.push({
          member: placed + index,
          x: family.panelX + column * (family.cellWidth + spec.familyGap),
          y: y + row * (family.cellHeight + spec.familyGap),
          width: family.cellWidth,
          height: family.cellHeight,
        });
      }

      page.placements.push({
        kind: "family",
        item,
        first,
        card: { x: spec.margin, y, width: cardWidth, height: first ? cardHeight : height },
        cells,
        x: spec.margin,
        y,
        width: contentWidth,
        height,
      });
      y += height + spec.gap;
      placed += count;
      first = false;
    }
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

    // Las tarjetas se van juntando en filas; una familia ocupa su propia fila, así
    // que antes de ella se cierra la fila que estuviera a medias.
    /** @type {T[]} */
    let row = [];
    for (const item of group.items) {
      const shape = familiesFit ? familyOf(item) : null;
      if (shape !== null && shape.members > 0) {
        placeRow(row, group.title);
        row = [];
        placeFamily(item, shape, group.title);
        continue;
      }
      row.push(item);
      if (row.length === spec.columns) {
        placeRow(row, group.title);
        row = [];
      }
    }
    placeRow(row, group.title);
    y += spec.gap / 2;
  }

  if (page.placements.length > 0) {
    pages.push(page);
  }
  return pages;
}
