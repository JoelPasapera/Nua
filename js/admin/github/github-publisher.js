// @ts-check

/**
 * @file Publicación en GitHub.
 * Responsabilidad única: leer el estado actual del repositorio y guardar todos
 * los cambios del panel en un solo commit.
 *
 * Se usa la «Git Data API» (blobs → árbol → commit → mover la rama) en lugar de
 * subir archivo por archivo: así la publicación es atómica. O entra todo
 * (fotos y catálogo) o no entra nada, y la tienda nunca queda a medias con un
 * catálogo que apunta a fotos que aún no existen. Además deja un solo commit
 * por publicación en el historial, fácil de deshacer desde GitHub.
 */

import { GitHubError, createGitHubClient } from "./github-client.js";
import { base64ToText, bytesToBase64, gitBlobSha } from "./git-blob.js";
import { planPublish } from "./publish-plan.js";
import { mapWithConcurrency } from "../../lib/task-pool.js";

/** @typedef {import("./github-client.js").GitHubClient} GitHubClient */
/** @typedef {import("./github-config.js").GitHubConfig} GitHubConfig */

/**
 * Foto instantánea de la rama publicada.
 * @typedef {Object} RepoSnapshot
 * @property {string} commitSha
 * @property {string} treeSha
 * @property {Map<string, string>} files  Ruta → sha de cada archivo.
 */

/**
 * @typedef {Object} RepoInfo
 * @property {string} defaultBranch
 * @property {boolean} canPush
 * @property {boolean} isPrivate
 */

/**
 * @typedef {Object} FileToPublish
 * @property {string} path
 * @property {Blob} data
 */

/**
 * @typedef {Object} PublishRequest
 * @property {FileToPublish[]} files       Todo lo que debe quedar en el repositorio.
 * @property {(snapshot: RepoSnapshot) => string[]} chooseDeletions
 *   Decide qué borrar mirando el estado real de la rama (se vuelve a llamar si hay que reintentar).
 * @property {string} message              Mensaje del commit.
 * @property {(text: string) => void} [onProgress]
 */

/**
 * @typedef {Object} PublishResult
 * @property {string | null} commitSha  null si no había nada que cambiar.
 * @property {number} uploaded
 * @property {number} deleted
 */

/** Veces que se reintenta si la rama avanzó mientras se publicaba. */
const MAX_ATTEMPTS = 3;

/**
 * Subidas simultáneas a GitHub. Cuatro acelera mucho la primera publicación
 * sin rozar los límites de GitHub para peticiones en paralelo.
 */
const UPLOAD_CONCURRENCY = 4;

/**
 * GitHub frena a quien crea contenido muy deprisa (unas 80 creaciones por
 * minuto). Las primeras subidas van a toda velocidad; a partir de aquí se
 * espacian para no llegar a ese límite en publicaciones grandes.
 */
const BURST_UPLOADS = 60;

/** Separación entre subidas una vez pasada la ráfaga inicial (unas 70 por minuto). */
const PACED_UPLOAD_MS = 850;

/** Cuánto se recuerda que un archivo ya se subió, para no repetirlo si hay que volver a publicar. */
const RECENT_UPLOAD_MS = 20 * 60 * 1000;

/**
 * Archivos subidos hace poco en esta sesión (huella Git → momento). GitHub los
 * conserva aunque la publicación no llegara a terminar, así que un segundo
 * intento solo sube lo que faltaba.
 * @type {Map<string, number>}
 */
const recentUploads = new Map();

/**
 * @param {string} sha
 * @returns {boolean}
 */
function wasUploadedRecently(sha) {
  const at = recentUploads.get(sha);
  return at !== undefined && Date.now() - at < RECENT_UPLOAD_MS;
}

/**
 * @param {number} ms
 * @returns {Promise<void>}
 */
function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Comprueba que el repositorio existe y que la clave puede escribir en él.
 * @param {GitHubClient} client
 * @returns {Promise<RepoInfo>}
 */
export async function inspectRepo(client) {
  /** @type {{ default_branch: string, private: boolean, permissions?: { push?: boolean } }} */
  const repo = await client.request("");
  return {
    defaultBranch: repo.default_branch,
    canPush: repo.permissions?.push === true,
    isPrivate: repo.private,
  };
}

/**
 * Abre el repositorio sobre su rama principal (la que el repositorio marque
 * como predeterminada, normalmente "main"). Se consulta cada vez: si un día
 * cambias la rama principal en GitHub, el panel la sigue sin configurar nada.
 * @param {GitHubConfig} config
 * @returns {Promise<{ client: GitHubClient, info: RepoInfo }>}
 */
export async function openRepository(config) {
  // La rama aún no se conoce; la consulta del repositorio no la necesita.
  const info = await inspectRepo(createGitHubClient({ ...config, branch: "" }));
  return { client: createGitHubClient({ ...config, branch: info.defaultBranch }), info };
}

/**
 * Lee la rama: su último commit y la lista completa de archivos.
 * @param {GitHubClient} client
 * @param {(seconds: number) => void} [onWait]  Al publicar: si GitHub pide una pausa, se espera avisando.
 * @returns {Promise<RepoSnapshot>}
 */
export async function readSnapshot(client, onWait) {
  const branch = encodeURIComponent(client.config.branch);

  /** @type {{ object: { sha: string } }} */
  const ref = await client.request(`/git/ref/heads/${branch}`, { onWait });
  /** @type {{ tree: { sha: string } }} */
  const commit = await client.request(`/git/commits/${ref.object.sha}`, { onWait });
  /** @type {{ truncated: boolean, tree: Array<{ path: string, type: string, sha: string }> }} */
  const tree = await client.request(`/git/trees/${commit.tree.sha}?recursive=1`, { onWait });

  if (tree.truncated) {
    // Solo pasa con repositorios de más de 100 000 archivos; una tienda nunca llega ahí.
    throw new GitHubError("El repositorio es demasiado grande para leerlo de una vez.", 0);
  }

  /** @type {Map<string, string>} */
  const files = new Map();
  for (const entry of tree.tree) {
    if (entry.type === "blob") {
      files.set(entry.path, entry.sha);
    }
  }
  return { commitSha: ref.object.sha, treeSha: commit.tree.sha, files };
}

/**
 * Lee un archivo de texto tal como está en la rama (sin esperar a GitHub Pages).
 * @param {GitHubClient} client
 * @param {RepoSnapshot} snapshot
 * @param {string} path
 * @returns {Promise<string | null>} null si el archivo no existe.
 */
export async function readTextFile(client, snapshot, path) {
  const sha = snapshot.files.get(path);
  if (sha === undefined) {
    return null;
  }
  /** @type {{ content: string, encoding: string }} */
  const blob = await client.request(`/git/blobs/${sha}`);
  return blob.encoding === "base64" ? base64ToText(blob.content) : blob.content;
}

/**
 * Sube un archivo y comprueba que GitHub le dio el mismo identificador calculado aquí.
 * @param {GitHubClient} client
 * @param {Uint8Array} bytes
 * @param {string} expectedSha
 * @param {(seconds: number) => void} onWait  GitHub pidió una pausa.
 * @returns {Promise<void>}
 */
async function uploadBlob(client, bytes, expectedSha, onWait) {
  /** @type {{ sha: string }} */
  const created = await client.request("/git/blobs", {
    method: "POST",
    body: { content: bytesToBase64(bytes), encoding: "base64" },
    onWait,
  });
  if (created.sha !== expectedSha) {
    throw new GitHubError("Un archivo llegó dañado a GitHub. Vuelve a publicar.", 0);
  }
}

/**
 * Publica todos los cambios en un solo commit.
 * Si alguien más movió la rama mientras tanto (otra computadora, una edición
 * en la web de GitHub), se vuelve a leer y se reintenta sin pisar su commit.
 * @param {GitHubClient} client
 * @param {PublishRequest} request
 * @returns {Promise<PublishResult>}
 */
export async function publishToGitHub(client, request) {
  const progress = request.onProgress ?? (() => {});

  progress("Preparando archivos…");
  /** @type {Array<{ path: string, sha: string, bytes: Uint8Array }>} */
  const local = await Promise.all(request.files.map(async (file) => {
    const bytes = new Uint8Array(await file.data.arrayBuffer());
    return { path: file.path, sha: await gitBlobSha(bytes), bytes };
  }));
  const bytesBySha = new Map(local.map((file) => [file.sha, file.bytes]));

  /** @param {number} seconds */
  const onWait = (seconds) => progress(`GitHub pide una pausa: se reanuda en ${seconds} s…`);

  /** Momento en que puede empezar la siguiente subida espaciada. */
  let nextPacedStart = 0;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    progress("Leyendo tu repositorio…");
    const snapshot = await readSnapshot(client, onWait);
    const plan = planPublish(snapshot.files, local, request.chooseDeletions(snapshot));

    if (plan.tree.length === 0) {
      return { commitSha: null, uploaded: 0, deleted: 0 };
    }

    // Lo subido en un intento anterior (de esta publicación o de una que falló hace poco) no se repite.
    const pending = plan.uploads.filter((file) => !wasUploadedRecently(file.sha));
    if (pending.length > 0) {
      progress(`Subiendo 0 de ${pending.length}…`);
    }
    // Varias subidas a la vez: casi todo el tiempo de cada una es espera de red.
    await mapWithConcurrency(pending, UPLOAD_CONCURRENCY, async (file, index) => {
      const bytes = bytesBySha.get(file.sha);
      if (bytes === undefined) {
        throw new Error(`Falta el contenido de ${file.path}.`);
      }
      if (index >= BURST_UPLOADS) {
        // Pasada la ráfaga, cada subida espera su turno para no superar el ritmo que admite GitHub.
        const start = Math.max(Date.now(), nextPacedStart);
        nextPacedStart = start + PACED_UPLOAD_MS;
        await sleep(start - Date.now());
      }
      await uploadBlob(client, bytes, file.sha, onWait);
      recentUploads.set(file.sha, Date.now());
    }, (done, total) => progress(`Subiendo ${done} de ${total}…`));

    progress("Guardando la versión…");
    /** @type {{ sha: string }} */
    let tree;
    try {
      tree = await client.request("/git/trees", {
        method: "POST",
        body: { base_tree: snapshot.treeSha, tree: plan.tree },
        onWait,
      });
    } catch (error) {
      // 422: a GitHub le falta algún archivo que dábamos por subido. Se olvida la lista y se sube todo de nuevo.
      const missingBlob = error instanceof GitHubError && error.status === 422 && recentUploads.size > 0;
      if (!missingBlob || attempt === MAX_ATTEMPTS) {
        throw error;
      }
      recentUploads.clear();
      continue;
    }
    /** @type {{ sha: string }} */
    const commit = await client.request("/git/commits", {
      method: "POST",
      body: { message: request.message, tree: tree.sha, parents: [snapshot.commitSha] },
      onWait,
    });

    try {
      // force: false → si la rama avanzó, GitHub responde 422 y se reintenta.
      await client.request(`/git/refs/heads/${encodeURIComponent(client.config.branch)}`, {
        method: "PATCH",
        body: { sha: commit.sha, force: false },
        onWait,
      });
      return { commitSha: commit.sha, uploaded: plan.uploads.length, deleted: plan.deletions.length };
    } catch (error) {
      const branchMoved = error instanceof GitHubError && error.status === 422;
      if (!branchMoved) {
        throw error;
      }
      // La rama avanzó (otra computadora publicó a la vez): se vuelve a leer y se reintenta.
    }
  }

  throw new GitHubError("No se pudo publicar porque el repositorio cambió varias veces seguidas. Inténtalo de nuevo.", 0);
}
