// @ts-check

/**
 * @file «Reclamos» en el panel.
 * Responsabilidad única: mostrar las hojas del Libro de Reclamaciones con su
 * plazo legal (15 días hábiles), y guardar y enviar la respuesta a cada una.
 * Usa la misma clave de GitHub con la que se publica: el servidor comprueba
 * con GitHub que quien la envía puede escribir en el repositorio. Desde aquí
 * se descarga también la copia del Libro en Excel (js/admin/backup/complaint-sheets.js).
 */

import { el, requireElement } from "../../lib/dom.js";
import { readGitHubConfig } from "../github/github-config.js";
import { fetchAllComplaints, fetchComplaints, respondToComplaint } from "../../data/complaints-api.js";
import { missingLegalData } from "../../data/store-settings.js";
import { businessDaysUntil, limaDate } from "../../domain/business-days.js";
import { complaintText, formatDate, formatLimaDateTime } from "../../domain/complaint.js";
import { STORE_NAME } from "../../domain/seo-text.js";
import { pluralize } from "../../lib/format.js";
import { createComplaintSheet } from "../../complaints/complaint-sheet.js";
import { complaintsBackupName, complaintsWorkbook } from "../backup/complaint-sheets.js";
import { createBackupButton } from "./backup-button.js";

/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../../ui/toast.js").Toaster} Toaster */
/** @typedef {import("../../data/complaints-api.js").ComplaintWithDue} ComplaintWithDue */
/** @typedef {import("../../domain/complaint.js").ProviderInfo} ProviderInfo */

/**
 * Estado del plazo de una hoja.
 * @typedef {Object} DeadlineStatus
 * @property {"done" | "ok" | "soon" | "late"} tone
 * @property {string} label
 */

/**
 * @param {ComplaintWithDue} complaint
 * @param {string} today  Fecha de Lima.
 * @returns {DeadlineStatus}
 */
export function deadlineStatus(complaint, today) {
  if (complaint.response !== null) {
    return { tone: "done", label: `Respondida el ${formatLimaDateTime(/** @type {string} */ (complaint.respondedAt)).slice(0, 10)}` };
  }
  const left = businessDaysUntil(today, complaint.dueDate);
  const due = formatDate(complaint.dueDate);
  if (left < 0) {
    return { tone: "late", label: `Vencida (${due}): responde cuanto antes` };
  }
  if (left === 0) {
    return { tone: "late", label: `Vence hoy (${due})` };
  }
  const days = left === 1 ? "1 día hábil" : `${left} días hábiles`;
  return { tone: left <= 3 ? "soon" : "ok", label: `Pendiente: quedan ${days} (vence el ${due})` };
}

/**
 * Datos del proveedor según lo que hay ahora en el panel.
 * @param {AdminStore} admin
 * @returns {ProviderInfo}
 */
function currentProvider(admin) {
  const legal = admin.store.getState().settings.legal;
  return { businessName: legal.businessName, tradeName: STORE_NAME, ruc: legal.ruc, address: legal.address, url: `${location.origin}/` };
}

/**
 * Enlace mailto con la respuesta, para enviarla a mano si el servidor no pudo.
 * @param {ComplaintWithDue} complaint
 * @param {ProviderInfo} provider
 * @returns {string}
 */
function mailtoLink(complaint, provider) {
  const subject = `Respuesta a tu hoja de reclamación N.° ${complaint.number}`;
  const body = `Hola, ${complaint.consumerName}:\n\n${complaint.response ?? ""}\n\n${complaintText(complaint, provider)}`;
  return `mailto:${encodeURIComponent(complaint.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/**
 * Una hoja en la lista: resumen, hoja completa y formulario de respuesta.
 * @param {ComplaintWithDue} complaint
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @param {string} token
 * @param {(updated: ComplaintWithDue) => void} onUpdated
 * @returns {HTMLDetailsElement}
 */
function complaintItem(complaint, admin, toast, token, onUpdated) {
  const provider = currentProvider(admin);
  const status = deadlineStatus(complaint, limaDate(new Date()));
  const textarea = el("textarea", {
    className: "input textarea",
    attrs: { rows: 5, maxlength: 5000, "aria-label": `Respuesta a la hoja ${complaint.number}`, placeholder: "Explica qué solución ofreces y cuándo." },
  });
  textarea.value = complaint.response ?? "";
  const feedback = el("p", { className: "complaint-item__feedback", attrs: { role: "status" } });
  const save = el("button", {
    className: "button button--small",
    text: complaint.response === null ? "Guardar y enviar respuesta" : "Corregir y volver a enviar",
    attrs: { type: "button" },
  });

  save.addEventListener("click", async () => {
    save.disabled = true;
    feedback.textContent = "Enviando…";
    const result = await respondToComplaint(token, complaint.id, textarea.value);
    save.disabled = false;
    if (!result.ok) {
      feedback.textContent = result.message;
      return;
    }
    feedback.replaceChildren();
    if (result.complaint.responseChannel === "domicilio") {
      toast.show("Respuesta guardada. El cliente pidió la respuesta en su domicilio: imprímela y hazla llegar.", { tone: "success", durationMs: 10000 });
    } else if (result.emailed) {
      toast.show(`Respuesta enviada a ${result.complaint.email}.`, { tone: "success" });
    } else {
      toast.show("Respuesta guardada, pero no se pudo enviar el correo. Envíala tú con el enlace.", { tone: "warning", durationMs: 12000 });
    }
    onUpdated(result.complaint);
  });

  const manualMail = complaint.response !== null && complaint.responseChannel === "correo"
    ? el("a", { className: "link-button", text: "Enviar la respuesta desde mi correo", attrs: { href: mailtoLink(complaint, provider) } })
    : null;

  return el("details", { className: `complaint-item complaint-item--${status.tone}` }, [
    el("summary", { className: "complaint-item__summary" }, [
      el("span", { className: "complaint-item__number mono", text: `N.° ${complaint.number}` }),
      el("span", { className: "complaint-item__who", text: `${complaint.kind === "reclamo" ? "Reclamo" : "Queja"} · ${complaint.consumerName}` }),
      el("span", { className: "complaint-item__status", text: status.label }),
    ]),
    el("div", { className: "complaint-item__body" }, [
      createComplaintSheet(complaint, provider, { includeNotes: false }),
      el("div", { className: "field" }, [
        el("span", { className: "field__label", text: "Observaciones y acciones adoptadas (tu respuesta)" }),
        textarea,
      ]),
      el("div", { className: "complaint-item__actions" }, [save, manualMail]),
      feedback,
    ]),
  ]);
}

/**
 * Abre el diálogo de reclamos.
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @param {(pending: number) => void} onCount
 * @returns {Promise<void>}
 */
async function openComplaintsDialog(admin, toast, onCount) {
  /** Las hojas que se ven en el diálogo: las más recientes. */
  /** @type {ComplaintWithDue[]} */
  let complaints = [];
  /** Marca para pedir las hojas más antiguas que no caben en la lista; null si están todas. */
  /** @type {number | null} */
  let olderComplaints = null;
  let token = "";

  // La copia lleva todas las hojas: las que se ven aquí y, si hay más en el servidor, también las anteriores.
  const backupButton = createBackupButton({
    toast,
    prepare: async () => {
      let all = complaints;
      if (olderComplaints !== null) {
        const everything = await fetchAllComplaints(token);
        if (!everything.ok) {
          return everything;
        }
        all = everything.complaints;
      }
      const now = new Date();
      return {
        ok: true,
        sheets: complaintsWorkbook(all, now, STORE_NAME),
        filename: complaintsBackupName(now),
        done: `Copia descargada: ${pluralize(all.length, "hoja", "hojas")}. Guárdala en un lugar seguro y no la compartas: lleva datos personales de tus clientes.`,
      };
    },
  });

  const body = el("div", { className: "complaints-admin" }, [el("p", { text: "Cargando reclamos…" })]);
  const form = el("form", { className: "admin-confirm__body", attrs: { method: "dialog" } }, [
    el("h2", { className: "admin-confirm__title", text: "Libro de Reclamaciones", attrs: { id: "complaints-title" } }),
    body,
    el("div", { className: "admin-confirm__actions" }, [
      backupButton,
      el("a", { className: "button button--ghost", text: "Ver la página pública", attrs: { href: "libro-de-reclamaciones", target: "_blank", rel: "noopener" } }),
      el("button", { className: "button", text: "Cerrar", attrs: { type: "submit" } }),
    ]),
  ]);
  const dialog = el("dialog", { className: "dialog admin-confirm admin-confirm--categories", attrs: { "aria-labelledby": "complaints-title" } }, [form]);
  dialog.addEventListener("close", () => dialog.remove());
  document.body.appendChild(dialog);
  dialog.showModal();

  /** @type {HTMLElement[]} */
  const notices = [];
  const missing = missingLegalData(admin.store.getState().settings.legal);
  if (missing.length > 0) {
    notices.push(el("p", { className: "complaints-admin__notice", text: `Faltan datos de la hoja: ${missing.join(", ")}. Complétalos en «Datos de la tienda» y publica.` }));
  }

  const config = readGitHubConfig();
  if (config === null) {
    body.replaceChildren(...notices, el("p", { text: "Para ver los reclamos, conecta primero GitHub con el botón «Publicar en la tienda». Se usa la misma clave." }));
    return;
  }

  token = config.token;
  const result = await fetchComplaints(token);
  if (!result.ok) {
    body.replaceChildren(...notices, el("p", { className: "field__error", text: result.message }));
    return;
  }
  complaints = result.complaints;
  olderComplaints = result.next;
  backupButton.hidden = complaints.length === 0;
  if (!result.configured) {
    notices.push(el("p", { className: "complaints-admin__notice", text: "El Libro de Reclamaciones aún no tiene base de datos en Cloudflare, así que la página pública no puede registrar hojas. Sigue los pasos de «Libro de Reclamaciones» en docs/GUIA-DEL-PANEL.md." }));
  }
  if (!result.mail) {
    notices.push(el("p", { className: "complaints-admin__notice", text: "El envío de correos no está configurado: el cliente no recibe su copia por correo (sí puede imprimirla) y tú no recibes avisos. Configura SMTP_USER y SMTP_PASS en Cloudflare." }));
  }

  if (olderComplaints !== null) {
    notices.push(el("p", {
      className: "field__optional",
      text: `Aquí se ven las ${complaints.length} hojas más recientes. Las anteriores siguen guardadas: «Descargar copia en Excel» las trae todas.`,
    }));
  }

  const list = el("div", { className: "complaints-admin__list" });
  const summary = el("p", { className: "complaints-admin__summary mono" });

  function render() {
    const pending = complaints.filter((complaint) => complaint.response === null).length;
    onCount(pending);
    summary.textContent = complaints.length === 0
      ? "Aún no hay hojas registradas."
      : `${complaints.length} hojas · ${pending} por responder`;
    // Primero las pendientes que vencen antes; luego las respondidas, de la más nueva a la más antigua.
    const ordered = [...complaints].sort((a, b) => {
      if ((a.response === null) !== (b.response === null)) {
        return a.response === null ? -1 : 1;
      }
      return a.response === null ? a.dueDate.localeCompare(b.dueDate) : b.id - a.id;
    });
    list.replaceChildren(...ordered.map((complaint) => complaintItem(complaint, admin, toast, token, (updated) => {
      complaints = complaints.map((item) => (item.id === updated.id ? updated : item));
      render();
    })));
  }

  body.replaceChildren(...notices, summary, list);
  render();
}

/**
 * Conecta el botón «Reclamos» y muestra cuántas hojas faltan responder.
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @returns {void}
 */
export function initComplaints(admin, toast) {
  const button = requireElement("[data-complaints]", HTMLButtonElement);
  const badge = requireElement("[data-complaints-badge]", HTMLElement);

  /** @param {number} pending */
  const showCount = (pending) => {
    badge.hidden = pending === 0;
    badge.textContent = String(pending);
    button.setAttribute("aria-label", pending === 0 ? "Reclamos" : `Reclamos: ${pending} por responder`);
  };

  button.addEventListener("click", () => {
    void openComplaintsDialog(admin, toast, showCount);
  });

  // Aviso silencioso al abrir el panel: si hay hojas pendientes, se ve el número.
  const config = readGitHubConfig();
  if (config !== null) {
    void fetchComplaints(config.token).then((result) => {
      if (result.ok) {
        showCount(result.complaints.filter((complaint) => complaint.response === null).length);
      }
    });
  }
}
