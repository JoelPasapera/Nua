// @ts-check

/**
 * @file Conexión con /api/reclamos.
 * Responsabilidad única: enviar una hoja de reclamación (tienda) y leer o
 * responder las hojas (panel), traduciendo los errores a mensajes claros.
 */

/** @typedef {import("../domain/complaint.js").Complaint} Complaint */
/** @typedef {import("../domain/complaint.js").ProviderInfo} ProviderInfo */
/** @typedef {Complaint & { dueDate: string }} ComplaintWithDue */

/**
 * @typedef {{ ok: true, complaint: ComplaintWithDue, provider: ProviderInfo, emailed: boolean }
 *   | { ok: false, message: string, fields: Record<string, string> }} SubmitResult
 */

/**
 * Mensaje de error de una respuesta JSON ({ error, fields }).
 * @param {Response} response
 * @returns {Promise<{ message: string, fields: Record<string, string> }>}
 */
async function readError(response) {
  try {
    const data = /** @type {{ error?: unknown, fields?: unknown }} */ (await response.json());
    const fields = typeof data.fields === "object" && data.fields !== null ? /** @type {Record<string, string>} */ (data.fields) : {};
    return { message: typeof data.error === "string" ? data.error : `Error ${response.status}.`, fields };
  } catch {
    return { message: `El servidor respondió con un error (${response.status}).`, fields: {} };
  }
}

/**
 * Envía una hoja de reclamación.
 * @param {Record<string, unknown>} payload
 * @returns {Promise<SubmitResult>}
 */
export async function submitComplaint(payload) {
  /** @type {Response} */
  let response;
  try {
    response = await fetch("/api/reclamos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    return { ok: false, message: "No hay conexión. Revisa tu internet e inténtalo de nuevo.", fields: {} };
  }
  if (!response.ok) {
    const error = await readError(response);
    return { ok: false, ...error };
  }
  const data = /** @type {{ complaint: ComplaintWithDue, provider: ProviderInfo, emailed: boolean }} */ (await response.json());
  return { ok: true, complaint: data.complaint, provider: data.provider, emailed: data.emailed === true };
}

/**
 * Una página de hojas. `next` es la marca para pedir la siguiente; null si no hay más.
 * @typedef {{ ok: true, complaints: ComplaintWithDue[], next: number | null, configured: boolean, mail: boolean } | { ok: false, message: string }} ListResult
 */

/**
 * Páginas que se piden como mucho al leer todas las hojas: un tope para que
 * una respuesta rara del servidor no deje al panel pidiendo páginas sin fin.
 */
const MAX_PAGES = 500;

/**
 * Hojas registradas (panel): las más recientes o, con `before`, la página que sigue.
 * @param {string} token  Clave de GitHub del panel.
 * @param {number | null} [before]  El `next` de la página anterior.
 * @returns {Promise<ListResult>}
 */
export async function fetchComplaints(token, before = null) {
  const url = before === null ? "/api/reclamos" : `/api/reclamos?antes=${before}`;
  try {
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!response.ok) {
      return { ok: false, message: (await readError(response)).message };
    }
    const data = /** @type {{ complaints: ComplaintWithDue[], next?: number | null, configured: boolean, mail: boolean }} */ (await response.json());
    return { ok: true, complaints: data.complaints, next: data.next ?? null, configured: data.configured, mail: data.mail };
  } catch {
    return { ok: false, message: "No se pudo conectar con el servidor de reclamos." };
  }
}

/**
 * Todas las hojas registradas, página a página (para la copia en Excel).
 * @param {string} token
 * @returns {Promise<{ ok: true, complaints: ComplaintWithDue[] } | { ok: false, message: string }>}
 */
export async function fetchAllComplaints(token) {
  /** @type {ComplaintWithDue[]} */
  const complaints = [];
  /** @type {number | null} */
  let before = null;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await fetchComplaints(token, before);
    if (!result.ok) {
      return result;
    }
    complaints.push(...result.complaints);
    if (result.next === null) {
      return { ok: true, complaints };
    }
    before = result.next;
  }
  return { ok: false, message: "Hay demasiadas hojas para leerlas de una vez. Inténtalo de nuevo o pide ayuda." };
}

/**
 * @typedef {{ ok: true, complaint: ComplaintWithDue, emailed: boolean } | { ok: false, message: string }} RespondResult
 */

/**
 * Guarda y envía la respuesta a una hoja (panel).
 * @param {string} token
 * @param {number} id
 * @param {string} responseText
 * @returns {Promise<RespondResult>}
 */
export async function respondToComplaint(token, id, responseText) {
  try {
    const response = await fetch(`/api/reclamos/${id}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ response: responseText }),
    });
    if (!response.ok) {
      return { ok: false, message: (await readError(response)).message };
    }
    const data = /** @type {{ complaint: ComplaintWithDue, emailed: boolean }} */ (await response.json());
    return { ok: true, complaint: data.complaint, emailed: data.emailed === true };
  } catch {
    return { ok: false, message: "No se pudo conectar con el servidor de reclamos." };
  }
}
