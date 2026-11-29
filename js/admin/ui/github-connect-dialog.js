// @ts-check

/**
 * @file Diálogo para conectar el panel con el repositorio de GitHub.
 * Responsabilidad única: pedir usuario, repositorio y clave de acceso,
 * comprobar que funcionan y guardarlos en este navegador.
 * Se hace una sola vez por computadora.
 */

import { el } from "../../lib/dom.js";
import { createGitHubClient } from "../github/github-client.js";
import { guessRepoFromLocation, readGitHubConfig, saveGitHubConfig } from "../github/github-config.js";
import { inspectRepo } from "../github/github-publisher.js";

/** @typedef {import("../github/github-config.js").GitHubConfig} GitHubConfig */

/** Página de GitHub para crear una clave limitada a un repositorio. */
const NEW_TOKEN_URL = "https://github.com/settings/personal-access-tokens/new";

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
    el("summary", { text: "Cómo crear la clave de acceso (2 minutos, una sola vez)" }),
    el("ol", {}, [
      el("li", {}, [
        "Abre ",
        el("a", { text: "esta página de GitHub", attrs: { href: NEW_TOKEN_URL, target: "_blank", rel: "noopener" } }),
        " con tu cuenta iniciada.",
      ]),
      el("li", {}, ["En ", el("strong", { text: "Token name" }), " escribe «Panel Núa». En ", el("strong", { text: "Expiration" }), " elige la fecha más lejana que te deje."]),
      el("li", {}, ["En ", el("strong", { text: "Repository access" }), " elige ", el("strong", { text: "Only select repositories" }), " y marca el repositorio de tu tienda."]),
      el("li", {}, ["En ", el("strong", { text: "Permissions → Repository permissions → Contents" }), " elige ", el("strong", { text: "Read and write" }), "."]),
      el("li", {}, ["Pulsa ", el("strong", { text: "Generate token" }), ", cópialo y pégalo aquí abajo. GitHub no te lo volverá a mostrar."]),
    ]),
    el("p", { className: "github-steps__note", text: "La clave solo sirve para tu tienda y se guarda únicamente en este navegador. Si un día pierdes la computadora, bórrala desde esa misma página de GitHub." }),
  ]);
}

/**
 * Abre el diálogo. Resuelve con la conexión guardada, o null si se canceló.
 * @returns {Promise<GitHubConfig | null>}
 */
export function openGitHubConnectDialog() {
  const saved = readGitHubConfig();
  const guess = guessRepoFromLocation(location);

  const ownerInput = textInput("owner", saved?.owner ?? guess?.owner ?? "", { required: true, placeholder: "tu-usuario" });
  const repoInput = textInput("repo", saved?.repo ?? guess?.repo ?? "", { required: true, placeholder: "nombre-del-repositorio" });
  const tokenInput = textInput("token", "", {
    type: "password",
    required: saved === null,
    placeholder: saved === null ? "github_pat_…" : "Déjalo vacío para mantener la clave actual",
  });
  const branchInput = textInput("branch", saved?.branch ?? "", { placeholder: "Se detecta sola" });
  const error = el("p", { className: "field__error", attrs: { role: "alert" } });
  const submit = el("button", { className: "button", text: "Conectar", attrs: { type: "submit", value: "ok" } });

  const form = el("form", { className: "admin-confirm__body", attrs: { method: "dialog" } }, [
    el("h2", { className: "admin-confirm__title", text: "Conectar con tu repositorio", attrs: { id: "github-title" } }),
    el("p", { text: "Así el panel publica tus cambios directo en GitHub y la tienda se actualiza sola. Solo se configura una vez en esta computadora." }),
    tokenSteps(),
    field("Usuario de GitHub", ownerInput),
    field("Repositorio", repoInput, "El nombre que aparece en la dirección del repositorio."),
    field("Clave de acceso (token)", tokenInput),
    field("Rama", branchInput, "Opcional. Si la dejas vacía se usa la rama principal."),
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
      const draft = {
        owner: ownerInput.value.trim(),
        repo: repoInput.value.trim().replace(/\.git$/, ""),
        branch: branchInput.value.trim() === "" ? "main" : branchInput.value.trim(),
        token,
      };
      if (draft.owner === "" || draft.repo === "" || draft.token === "") {
        error.textContent = "Completa el usuario, el repositorio y la clave.";
        return;
      }

      submit.disabled = true;
      submit.textContent = "Comprobando…";
      error.textContent = "";
      try {
        const info = await inspectRepo(createGitHubClient(draft));
        if (!info.canPush) {
          throw new Error("La clave puede leer el repositorio pero no escribir en él. Al crearla, en «Contents» elige «Read and write».");
        }
        if (branchInput.value.trim() === "") {
          draft.branch = info.defaultBranch;
        }
        saveGitHubConfig(draft);
        result = draft;
        dialog.close();
      } catch (problem) {
        error.textContent = problem instanceof Error ? problem.message : String(problem);
      } finally {
        submit.disabled = false;
        submit.textContent = "Conectar";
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
