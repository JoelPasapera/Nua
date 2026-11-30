// @ts-check

/**
 * @file Diálogo para conectar el panel con el repositorio de GitHub.
 * Responsabilidad única: pedir la clave de acceso, comprobar que puede
 * publicar en el repositorio de la tienda (siempre JoelPasapera/Nua) y
 * guardarla en este navegador. Se hace una vez por computadora.
 */

import { el } from "../../lib/dom.js";
import { GitHubError } from "../github/github-client.js";
import { STORE_REPO, readGitHubConfig, saveGitHubToken } from "../github/github-config.js";
import { openRepository } from "../github/github-publisher.js";

/** @typedef {import("../github/github-config.js").GitHubConfig} GitHubConfig */

/** Página de GitHub para crear una clave limitada a un repositorio (para la cuenta dueña). */
const NEW_TOKEN_URL = "https://github.com/settings/personal-access-tokens/new";

/**
 * Página para crear una clave clásica, ya con el permiso «repo» marcado.
 * Es la que sirve para una cuenta colaboradora: la clave nueva («fine-grained»)
 * solo llega a repositorios cuyo dueño es la propia cuenta.
 */
const CLASSIC_TOKEN_URL = "https://github.com/settings/tokens/new?scopes=repo&description=Panel%20N%C3%BAa";

/**
 * Crea un campo con su etiqueta.
 * @param {string} label
 * @param {HTMLInputElement} input
 * @param {string} [hint]
 * @returns {HTMLElement}
 */
function field(label, input, hint) {
  return el("label", { className: "field" }, [
    el("span", { className: "field__label", text: label }),
    input,
    hint === undefined ? null : el("span", { className: "field__optional", text: hint }),
  ]);
}

/**
 * @param {string} name
 * @param {string} value
 * @param {Record<string, string | boolean>} [extra]
 * @returns {HTMLInputElement}
 */
function textInput(name, value, extra = {}) {
  return el("input", {
    className: "input",
    attrs: { name, value, autocomplete: "off", spellcheck: "false", autocapitalize: "off", ...extra },
  });
}

/**
 * Pasos para crear la clave, escritos para alguien que nunca lo hizo.
 * @returns {HTMLElement}
 */
function tokenSteps() {
  return el("details", { className: "github-steps" }, [
    el("summary", { text: "¿No tienes tu clave? Así se crea" }),
    el("p", { className: "github-steps__case", text: "Si entras con la cuenta dueña de la tienda (JoelPasapera):" }),
    el("ol", {}, [
      el("li", {}, [
        "Abre ",
        el("a", { text: "esta página de GitHub", attrs: { href: NEW_TOKEN_URL, target: "_blank", rel: "noopener" } }),
        " con tu cuenta iniciada.",
      ]),
      el("li", {}, ["En ", el("strong", { text: "Token name" }), " escribe «Panel Núa». En ", el("strong", { text: "Expiration" }), " elige la fecha más lejana que te deje."]),
      el("li", {}, ["En ", el("strong", { text: "Repository access" }), " elige ", el("strong", { text: "Only select repositories" }), " y marca ", el("strong", { text: "Nua" }), "."]),
      el("li", {}, ["En ", el("strong", { text: "Permissions → Repository permissions → Contents" }), " elige ", el("strong", { text: "Read and write" }), "."]),
      el("li", {}, ["Pulsa ", el("strong", { text: "Generate token" }), ", cópialo y pégalo arriba. GitHub no te lo volverá a mostrar."]),
    ]),
    el("p", { className: "github-steps__case", text: "Si entras con otra cuenta invitada como colaboradora (por ejemplo, la cuenta del negocio):" }),
    el("ol", {}, [
      el("li", {}, ["Acepta primero la invitación: con esa cuenta abre ", el("a", { text: "github.com/JoelPasapera/Nua/invitations", attrs: { href: "https://github.com/JoelPasapera/Nua/invitations", target: "_blank", rel: "noopener" } }), " y pulsa ", el("strong", { text: "Accept invitation" }), "."]),
      el("li", {}, [
        "Abre ",
        el("a", { text: "esta página para una clave clásica", attrs: { href: CLASSIC_TOKEN_URL, target: "_blank", rel: "noopener" } }),
        " (ya trae marcado ", el("strong", { text: "repo" }), "). La clave nueva («fine-grained») no sirve para colaboradores.",
      ]),
      el("li", {}, ["Elige la duración en ", el("strong", { text: "Expiration" }), ", pulsa ", el("strong", { text: "Generate token" }), " y pega aquí la clave (empieza con ghp_)."]),
    ]),
    el("p", { className: "github-steps__note", text: "La clave solo se guarda en este navegador. Si un día pierdes el dispositivo, bórrala desde GitHub (Settings → Developer settings)." }),
  ]);
}

/**
 * La clave funciona pero no llega a la tienda: casi siempre es una cuenta
 * colaboradora con una clave «fine-grained», o una invitación aún sin aceptar.
 */
const NO_ACCESS_MESSAGE = "Esta clave no tiene permiso para cambiar la tienda. Si es de una cuenta colaboradora, acepta la invitación y crea una clave clásica (pasos abajo, segundo caso).";

/**
 * Mensaje sencillo para quien edita la tienda, sin detalles técnicos.
 *
 * Solo culpa a la clave cuando el fallo es de la clave: un corte de red, una
 * caída de GitHub o una pausa por demasiadas peticiones se explican como lo
 * que son, para que nadie cree una clave nueva sin necesidad.
 * @param {unknown} problem
 * @returns {string}
 */
export function friendlyError(problem) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "No hay conexión a internet. Revísala e inténtalo de nuevo.";
  }

  if (problem instanceof GitHubError) {
    const isPause = problem.retryAfterMs !== null;
    const noAnswer = problem.status === 0;
    if (isPause || noAnswer) {
      // El cliente ya lo explica: «GitHub pide una pausa…» o «No hay conexión con GitHub…».
      return problem.message;
    }
    if (problem.status >= 500) {
      return "GitHub no está respondiendo ahora mismo. Inténtalo de nuevo en unos minutos.";
    }
    if (problem.status === 403 || problem.status === 404) {
      return NO_ACCESS_MESSAGE;
    }
  }

  return "No pudimos usar esa clave. Revisa que la hayas copiado completa, o crea una nueva con los pasos de abajo.";
}

/**
 * Abre el diálogo. Resuelve con la conexión guardada, o null si se canceló.
 * @returns {Promise<GitHubConfig | null>}
 */
export function openGitHubConnectDialog() {
  const saved = readGitHubConfig();

  const tokenInput = textInput("token", "", {
    type: "password",
    required: saved === null,
    placeholder: saved === null ? "Pega aquí tu clave" : "Déjalo vacío para seguir usando la actual",
  });
  const error = el("p", { className: "field__error", attrs: { role: "alert" } });
  const submit = el("button", { className: "button", text: "Continuar", attrs: { type: "submit", value: "ok" } });

  const form = el("form", { className: "admin-confirm__body", attrs: { method: "dialog" } }, [
    el("h2", { className: "admin-confirm__title", text: "Ingresa tu clave de GitHub", attrs: { id: "github-title" } }),
    el("p", { text: "Para guardar tus cambios en la tienda virtual, pega tu clave de GitHub. Solo te la pedimos una vez en este dispositivo." }),
    field("Clave de GitHub", tokenInput),
    tokenSteps(),
    error,
    el("div", { className: "admin-confirm__actions" }, [
      el("button", { className: "button button--ghost", text: "Cancelar", attrs: { type: "button", value: "cancel" } }),
      submit,
    ]),
  ]);

  const dialog = el("dialog", { className: "dialog admin-confirm admin-confirm--wide", attrs: { "aria-labelledby": "github-title" } }, [form]);

  return new Promise((resolve) => {
    /** @type {GitHubConfig | null} */
    let result = null;

    const cancel = form.querySelector('button[value="cancel"]');
    cancel?.addEventListener("click", () => dialog.close());

    form.addEventListener("submit", (event) => {
      // Se comprueba la conexión antes de cerrar: el diálogo se queda abierto si falla.
      event.preventDefault();
      void connect();
    });

    async function connect() {
      const token = tokenInput.value.trim() === "" ? saved?.token ?? "" : tokenInput.value.trim();
      /** @type {GitHubConfig} */
      const draft = { ...STORE_REPO, token };
      if (draft.token === "") {
        error.textContent = "Pega tu clave de GitHub.";
        return;
      }

      submit.disabled = true;
      submit.textContent = "Comprobando…";
      error.textContent = "";
      try {
        const { info } = await openRepository(draft);
        if (!info.canPush) {
          // La clave ve la tienda pero no puede guardar en ella.
          error.textContent = NO_ACCESS_MESSAGE;
          return;
        }
        saveGitHubToken(draft.token);
        result = draft;
        dialog.close();
      } catch (problem) {
        error.textContent = friendlyError(problem);
      } finally {
        submit.disabled = false;
        submit.textContent = "Continuar";
      }
    }

    dialog.addEventListener("close", () => {
      resolve(result);
      dialog.remove();
    });

    document.body.appendChild(dialog);
    dialog.showModal();
  });
}
