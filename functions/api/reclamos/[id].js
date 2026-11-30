// @ts-check

/**
 * @file PATCH /api/reclamos/<id> (Cloudflare Pages Function).
 * Responsabilidad única: guardar la respuesta del proveedor a una hoja y
 * enviarla al consumidor (solo desde el panel, con la clave de GitHub).
 */

import { respondComplaint } from "../../../server/complaints/complaint-api.js";
import { guarded } from "../../../server/http.js";

/**
 * @param {{ request: Request, env: import("../../../server/complaints/complaint-api.js").ComplaintEnv, params: { id?: string | string[] } }} context
 * @returns {Promise<Response>}
 */
export function onRequestPatch(context) {
  return guarded("reclamos", "No se pudo guardar la respuesta. Inténtalo de nuevo en un momento.", () => respondComplaint(context.request, context.env, String(context.params.id ?? "")));
}
