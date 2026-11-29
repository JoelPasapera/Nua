// @ts-check

/**
 * @file /api/reclamos (Cloudflare Pages Function).
 * Responsabilidad única: recibir hojas del Libro de Reclamaciones (POST,
 * público) y entregar la lista al panel (GET, con la clave de GitHub).
 */

import { createComplaint, listForAdmin } from "../../../server/complaints/complaint-api.js";

/** @typedef {{ request: Request, env: import("../../../server/complaints/complaint-api.js").ComplaintEnv }} Context */

/**
 * @param {Context} context
 * @returns {Promise<Response>}
 */
export function onRequestPost(context) {
  return createComplaint(context.request, context.env);
}

/**
 * @param {Context} context
 * @returns {Promise<Response>}
 */
export function onRequestGet(context) {
  return listForAdmin(context.request, context.env);
}
