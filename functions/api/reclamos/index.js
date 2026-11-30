// @ts-check

/**
 * @file /api/reclamos (Cloudflare Pages Function).
 * Responsabilidad única: recibir hojas del Libro de Reclamaciones (POST,
 * público) y entregar la lista al panel (GET, con la clave de GitHub).
 */

import { createComplaint, listForAdmin } from "../../../server/complaints/complaint-api.js";
import { guarded } from "../../../server/http.js";

/** @typedef {{ request: Request, env: import("../../../server/complaints/complaint-api.js").ComplaintEnv }} Context */

/**
 * @param {Context} context
 * @returns {Promise<Response>}
 */
export function onRequestPost(context) {
  return guarded("reclamos", "No se pudo registrar la hoja. Inténtalo de nuevo en un momento.", () => createComplaint(context.request, context.env));
}

/**
 * @param {Context} context
 * @returns {Promise<Response>}
 */
export function onRequestGet(context) {
  return guarded("reclamos", "No se pudieron leer las hojas. Inténtalo de nuevo en un momento.", () => listForAdmin(context.request, context.env));
}
