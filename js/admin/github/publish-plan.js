// @ts-check

/**
 * @file Plan de una publicación.
 * Responsabilidad única: decidir, comparando lo que hay en el repositorio con
 * lo que hay en el panel, qué archivos hay que subir y cuáles borrar.
 * Funciones puras, sin red: se prueban en Node.
 */

/**
 * @typedef {Object} LocalFile
 * @property {string} path   Ruta dentro del repositorio ("data/catalogo.json").
 * @property {string} sha    Identificador Git del contenido (ver git-blob.js).
 */

/**
 * Entrada del árbol que se envía a GitHub. sha null borra el archivo.
 * @typedef {Object} TreeEntry
 * @property {string} path
 * @property {"100644"} mode
 * @property {"blob"} type
 * @property {string | null} sha
 */

/**
 * @typedef {Object} PublishPlan
 * @property {LocalFile[]} uploads    Archivos nuevos o cambiados (hay que subir su contenido).
 * @property {string[]} deletions     Archivos que se quitan del repositorio.
 * @property {TreeEntry[]} tree       Cambios del árbol, listos para la API.
 */

/**
 * Archivos de una carpeta del repositorio que ya no usa el catálogo.
 * @param {ReadonlyMap<string, string>} remoteFiles  Ruta → sha de todo el repositorio.
 * @param {string} folder                          Carpeta a revisar ("assets/productos").
 * @param {ReadonlySet<string>} referenced          Rutas que sí se usan.
 * @returns {string[]} ordenadas, para que el resultado sea estable.
 */
export function findOrphans(remoteFiles, folder, referenced) {
  const prefix = folder.endsWith("/") ? folder : `${folder}/`;
  /** @type {string[]} */
  const orphans = [];
  for (const path of remoteFiles.keys()) {
    if (path.startsWith(prefix) && !referenced.has(path)) {
      orphans.push(path);
    }
  }
  return orphans.sort();
}

/**
 * Arma el plan: sube solo lo que cambió y borra lo pedido.
 * Un archivo cuyo sha ya coincide con el del repositorio no se toca, así que
 * publicar dos veces seguidas sin cambios no genera trabajo.
 * @param {ReadonlyMap<string, string>} remoteFiles
 * @param {readonly LocalFile[]} localFiles
 * @param {readonly string[]} toDelete
 * @returns {PublishPlan}
 */
export function planPublish(remoteFiles, localFiles, toDelete) {
  const uploads = localFiles.filter((file) => remoteFiles.get(file.path) !== file.sha);
  const uploadPaths = new Set(uploads.map((file) => file.path));

  // Solo se borra lo que existe y lo que no se está subiendo en esta misma publicación.
  const deletions = toDelete.filter((path) => remoteFiles.has(path) && !uploadPaths.has(path));

  /** @type {TreeEntry[]} */
  const tree = [
    ...uploads.map((file) => /** @type {TreeEntry} */ ({ path: file.path, mode: "100644", type: "blob", sha: file.sha })),
    ...deletions.map((path) => /** @type {TreeEntry} */ ({ path, mode: "100644", type: "blob", sha: null })),
  ];

  return { uploads, deletions, tree };
}
