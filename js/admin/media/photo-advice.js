// @ts-check

/**
 * @file Consejos sobre las fotos recién subidas.
 * Responsabilidad única: con las medidas de cada foto, decidir si conviene
 * avisar de algo a quien la sube —se verá borrosa, o no llenará el recuadro
 * por sí sola— y redactar el aviso. La foto se acepta igual: esto solo orienta.
 *
 * El recuadro de la tienda es cuadrado (DESIGN.md, «Fotos de producto»).
 */

/**
 * Lado, en píxeles, de la foto cuadrada que se recomienda subir: el de la
 * versión para ampliar (ZOOM_SIZE en image-processor.js). Con menos, la foto se
 * ve bien pero al ampliarla no hay más detalle que enseñar.
 */
export const IDEAL_SIDE = 1600;

/**
 * Lado mayor mínimo para que la foto se vea nítida. Coincide con el tamaño al
 * que el panel guarda la foto de la ficha (FULL_SIZE en image-processor.js):
 * una foto más pequeña se estira al mostrarla.
 */
export const SHARP_SIDE = 800;

/**
 * Hasta qué proporción (lado mayor ÷ lado menor) una foto con fondo se
 * considera «casi cuadrada»: llega al formato 4:5 de los afiches verticales,
 * que deja en el recuadro unas bandas pequeñas.
 */
export const NEAR_SQUARE_RATIO = 1.26;

/** Cuántos nombres de archivo caben en un aviso antes de resumir. */
const MAX_NAMES = 2;

/**
 * Cómo es una foto original.
 * @typedef {Object} PhotoFacts
 * @property {number} width    Ancho, en px.
 * @property {number} height   Alto, en px.
 * @property {boolean} opaque  true si trae fondo propio (afiche, foto de estudio); false si es un recorte con transparencia.
 */

/**
 * Lo que conviene avisar de una foto.
 * @typedef {Object} PhotoIssues
 * @property {boolean} small      Es pequeña: se verá borrosa.
 * @property {boolean} notSquare  Trae fondo propio y no es cuadrada: no llenará el recuadro por sí sola.
 */

/**
 * Una foto recién subida.
 * @typedef {Object} UploadedPhoto
 * @property {string} name       Nombre del archivo, para nombrarla en el aviso.
 * @property {PhotoFacts} facts
 */

/**
 * Un aviso para mostrar a quien subió las fotos.
 * @typedef {Object} UploadNotice
 * @property {"warning" | "neutral"} tone
 * @property {string} message
 */

/**
 * @param {PhotoFacts} facts
 * @returns {PhotoIssues}
 */
export function photoIssues(facts) {
  const longSide = Math.max(facts.width, facts.height);
  const shortSide = Math.max(1, Math.min(facts.width, facts.height));
  return {
    small: longSide < SHARP_SIDE,
    // A un recorte no le afecta: se apoya sobre el papel, con la forma que tenga.
    notSquare: facts.opaque && longSide / shortSide > NEAR_SQUARE_RATIO,
  };
}

/**
 * "183 × 229 px".
 * @param {PhotoFacts} facts
 * @returns {string}
 */
function measure(facts) {
  return `${facts.width} × ${facts.height} px`;
}

/**
 * "«a.jpg»", "«a.jpg» y «b.jpg»" o "«a.jpg», «b.jpg» y 3 más".
 * @param {readonly UploadedPhoto[]} photos
 * @returns {string}
 */
function nameList(photos) {
  const names = photos.slice(0, MAX_NAMES).map((photo) => `«${photo.name}»`);
  const rest = photos.length - names.length;
  if (rest > 0) {
    return `${names.join(", ")} y ${rest} más`;
  }
  return names.join(" y ");
}

/**
 * Aviso de fotos pequeñas.
 * @param {readonly UploadedPhoto[]} photos
 * @returns {string}
 */
function smallMessage(photos) {
  const advice = `Sube fotos de ${SHARP_SIDE} px o más; lo ideal es ${IDEAL_SIDE} × ${IDEAL_SIDE}.`;
  if (photos.length === 1) {
    return `${nameList(photos)} mide ${measure(photos[0].facts)} y se verá borrosa. ${advice}`;
  }
  return `${nameList(photos)} son pequeñas y se verán borrosas. ${advice}`;
}

/**
 * Aviso de fotos con fondo que no son cuadradas.
 * @param {readonly UploadedPhoto[]} photos
 * @returns {string}
 */
function notSquareMessage(photos) {
  const ideal = `${IDEAL_SIDE} × ${IDEAL_SIDE} px`;
  if (photos.length === 1) {
    return `${nameList(photos)} no es cuadrada (${measure(photos[0].facts)}): se mostrará entera y el recuadro se completará con el fondo de la propia foto. Para que lo llene sola, súbela cuadrada: ${ideal}.`;
  }
  return `${nameList(photos)} no son cuadradas: se mostrarán enteras y el recuadro se completará con su propio fondo. Para que lo llenen solas, súbelas cuadradas: ${ideal}.`;
}

/**
 * Avisos para un grupo de fotos subidas de una vez: como mucho uno por motivo,
 * para no llenar la pantalla cuando se suben muchas.
 * @param {readonly UploadedPhoto[]} photos
 * @returns {UploadNotice[]}
 */
export function uploadNotices(photos) {
  const small = photos.filter((photo) => photoIssues(photo.facts).small);
  const notSquare = photos.filter((photo) => photoIssues(photo.facts).notSquare);

  /** @type {UploadNotice[]} */
  const notices = [];
  if (small.length > 0) {
    notices.push({ tone: "warning", message: smallMessage(small) });
  }
  if (notSquare.length > 0) {
    notices.push({ tone: "neutral", message: notSquareMessage(notSquare) });
  }
  return notices;
}
