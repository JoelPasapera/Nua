// @ts-check

/**
 * @file Acceso a la carpeta del proyecto en la computadora.
 * Responsabilidad única: pedir permiso una vez para la carpeta de la tienda y
 * escribir (o borrar) archivos dentro de ella con la File System Access API.
 *
 * La API existe en Chrome y Edge de escritorio. En los demás navegadores el
 * panel ofrece descargar un ZIP en su lugar (ver save-panel.js).
 * El permiso se recuerda entre visitas guardando el "handle" en IndexedDB.
 */

/**
 * Tipos mínimos que aún no trae lib.dom de TypeScript.
 * @typedef {FileSystemDirectoryHandle & {
 *   queryPermission(options: { mode: "readwrite" }): Promise<PermissionState>,
 *   requestPermission(options: { mode: "readwrite" }): Promise<PermissionState>,
 *   values(): AsyncIterable<FileSystemHandle>
 * }} DirectoryHandle
 */

const DB_NAME = "nua-admin";
const STORE = "handles";
const KEY = "project";

/**
 * @returns {boolean}
 */
export function canWriteFolders() {
  return typeof (/** @type {any} */ (window).showDirectoryPicker) === "function";
}

/* ---------------------------- Recordar la carpeta ---------------------------- */

/**
 * @returns {Promise<IDBDatabase>}
 */
function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * @param {DirectoryHandle} handle
 * @returns {Promise<void>}
 */
async function rememberHandle(handle) {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(handle, KEY);
    tx.oncomplete = () => resolve(undefined);
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

/**
 * @returns {Promise<DirectoryHandle | null>}
 */
async function recallHandle() {
  try {
    const db = await openDb();
    const handle = await new Promise((resolve, reject) => {
      const request = db.transaction(STORE).objectStore(STORE).get(KEY);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return handle;
  } catch {
    return null;
  }
}

/* ---------------------------- Elegir y verificar ---------------------------- */

/**
 * Comprueba que la carpeta es la de la tienda (tiene index.html y data/).
 * @param {DirectoryHandle} dir
 * @returns {Promise<boolean>}
 */
async function looksLikeProject(dir) {
  try {
    await dir.getFileHandle("index.html");
    await dir.getDirectoryHandle("data");
    return true;
  } catch {
    return false;
  }
}

/**
 * Nombre de la carpeta recordada, si hay una.
 * @returns {Promise<string | null>}
 */
export async function rememberedFolderName() {
  const handle = await recallHandle();
  return handle === null ? null : handle.name;
}

/**
 * Devuelve la carpeta del proyecto con permiso de escritura. Usa la recordada
 * si sigue teniendo permiso (o si la persona lo concede); si no, pide elegirla.
 * Debe llamarse desde un clic: los navegadores exigen un gesto del usuario.
 * @param {{ forceChoose?: boolean }} [options]
 * @returns {Promise<DirectoryHandle>}
 * @throws {Error} si se cancela o la carpeta no es la de la tienda.
 */
export async function getProjectFolder(options = {}) {
  if (options.forceChoose !== true) {
    const remembered = await recallHandle();
    if (remembered !== null) {
      let permission = await remembered.queryPermission({ mode: "readwrite" });
      if (permission === "prompt") {
        permission = await remembered.requestPermission({ mode: "readwrite" });
      }
      if (permission === "granted" && (await looksLikeProject(remembered))) {
        return remembered;
      }
    }
  }

  /** @type {DirectoryHandle} */
  const chosen = await /** @type {any} */ (window).showDirectoryPicker({ id: "nua-proyecto", mode: "readwrite" });
  if (!(await looksLikeProject(chosen))) {
    throw new Error("Esa carpeta no es la de la tienda. Elige la carpeta que contiene index.html y la carpeta data.");
  }
  await rememberHandle(chosen);
  return chosen;
}

/* ---------------------------- Leer y escribir ---------------------------- */

/**
 * Baja por las subcarpetas de una ruta, creándolas si hace falta.
 * @param {DirectoryHandle} root
 * @param {string[]} parts
 * @param {boolean} create
 * @returns {Promise<DirectoryHandle>}
 */
async function descend(root, parts, create) {
  let dir = root;
  for (const part of parts) {
    dir = /** @type {DirectoryHandle} */ (await dir.getDirectoryHandle(part, { create }));
  }
  return dir;
}

/**
 * Escribe un archivo en una ruta relativa a la carpeta del proyecto.
 * @param {DirectoryHandle} root
 * @param {string} path  Con "/" (p. ej. "assets/productos/x/1.webp").
 * @param {Blob} data
 * @returns {Promise<void>}
 */
export async function writeFile(root, path, data) {
  const parts = path.split("/");
  const fileName = /** @type {string} */ (parts.pop());
  const dir = await descend(root, parts, true);
  const file = await dir.getFileHandle(fileName, { create: true });
  const writable = await file.createWritable();
  await writable.write(data);
  await writable.close();
}

/**
 * Lista recursivamente los archivos bajo una subcarpeta.
 * @param {DirectoryHandle} root
 * @param {string} base  Por ejemplo, "assets/productos".
 * @returns {Promise<string[]>} Rutas relativas a la raíz del proyecto.
 */
export async function listFiles(root, base) {
  /** @type {string[]} */
  const found = [];

  /**
   * @param {DirectoryHandle} dir
   * @param {string} prefix
   */
  async function walk(dir, prefix) {
    for await (const entry of dir.values()) {
      const path = `${prefix}/${entry.name}`;
      if (entry.kind === "directory") {
        await walk(/** @type {DirectoryHandle} */ (entry), path);
      } else {
        found.push(path);
      }
    }
  }

  try {
    await walk(await descend(root, base.split("/"), false), base);
  } catch {
    // La carpeta aún no existe: no hay archivos.
  }
  return found;
}

/**
 * Borra un archivo; si su carpeta queda vacía, la borra también.
 * @param {DirectoryHandle} root
 * @param {string} path
 * @returns {Promise<void>}
 */
export async function deleteFile(root, path) {
  const parts = path.split("/");
  const fileName = /** @type {string} */ (parts.pop());
  const dir = await descend(root, parts, false);
  await dir.removeEntry(fileName);

  let isEmpty = true;
  for await (const _entry of dir.values()) {
    isEmpty = false;
    break;
  }
  if (isEmpty && parts.length > 2) {
    const parent = await descend(root, parts.slice(0, -1), false);
    await parent.removeEntry(/** @type {string} */ (parts[parts.length - 1]));
  }
}
