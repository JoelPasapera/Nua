// @ts-check

/**
 * @file Diálogo «Fotos en lote».
 * Responsabilidad única: recibir muchas fotos a la vez, proponer a qué producto
 * va cada una según el nombre de su archivo (bulk/photo-match.js), dejar
 * corregir el reparto y subirlas todas de una vez, con opción de deshacer.
 *
 * Cada foto pasa por la misma cadena que las del formulario de un producto:
 * se optimiza en el worker (image-processor.js) y queda pendiente de publicar
 * (image-store.js).
 */

import { photoFileName } from "../../domain/photo-name.js";
import { el, requireElement, replaceChildren } from "../../lib/dom.js";
import { pluralize } from "../../lib/format.js";
import { comparePhotoOrder, matchPhotos, withNewPhotos } from "../bulk/photo-match.js";
import { processImage } from "../image-processor.js";
import { addPendingImage } from "../image-store.js";
import { uploadNotices } from "../media/photo-advice.js";
import { randomSuffix } from "../slug.js";

/** @typedef {import("../../types.js").Product} Product */
/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../../ui/toast.js").Toaster} Toaster */
/** @typedef {import("../bulk/photo-match.js").MatchReason} MatchReason */
/** @typedef {import("../media/photo-advice.js").UploadedPhoto} UploadedPhoto */

/**
 * Una foto del lote.
 * @typedef {Object} BatchPhoto
 * @property {File} file
 * @property {string} url                       URL temporal para la miniatura.
 * @property {string | null} productId          Producto al que irá; null si no se sube.
 * @property {MatchReason | "manual" | null} reason  Cómo se decidió el producto.
 * @property {number} order                     Número de orden que trae el nombre del archivo (0 si no trae).
 */

/** Extensiones de foto, para los archivos que llegan sin tipo (pasa al arrastrar desde algunas carpetas). */
const PHOTO_EXTENSION = /\.(jpe?g|png|webp|avif|gif|bmp)$/i;

/** Nombres de archivo que se citan en un aviso; el resto se cuenta. */
const MAX_NAMED_FAILURES = 3;

/** Cómo se explica cada forma de reconocer el producto. */
/** @type {Record<MatchReason | "manual", string>} */
const REASON_TEXT = {
  code: "por su código",
  link: "por su enlace",
  name: "por su nombre",
  similar: "nombre parecido: compruébalo",
  manual: "elegido a mano",
};

/**
 * ¿Es una foto? Por su tipo o, si no lo trae, por su extensión.
 * @param {File} file
 * @returns {boolean}
 */
function isPhoto(file) {
  return file.type.startsWith("image/") || (file.type === "" && PHOTO_EXTENSION.test(file.name));
}

/**
 * Frase sobre las fotos que no se pudieron subir, o "" si se subieron todas.
 * @param {readonly string[]} names  Nombres de los archivos que fallaron.
 * @returns {string}
 */
function failureSentence(names) {
  if (names.length === 0) {
    return "";
  }
  const listed = names.slice(0, MAX_NAMED_FAILURES).join(", ");
  const more = names.length > MAX_NAMED_FAILURES ? ` y ${names.length - MAX_NAMED_FAILURES} más` : "";
  const lead = names.length === 1 ? "No se pudo leer" : `No se pudieron leer ${names.length}:`;
  return `${lead} ${listed}${more}. Prueba con JPG, PNG o WebP de menos de 30 MB.`;
}

/**
 * Identifica un archivo para no añadirlo dos veces al mismo lote.
 * @param {File} file
 * @returns {string}
 */
function fileKey(file) {
  return `${file.name}|${file.size}|${file.lastModified}`;
}

/**
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @returns {void}
 */
function openPhotoBatchDialog(admin, toast) {
  /** @type {BatchPhoto[]} */
  let photos = [];
  /** Archivos que se dejaron fuera por no ser fotos. */
  let rejected = 0;
  /** Se están optimizando las fotos: el diálogo no se puede cerrar sin más. */
  let busy = false;
  /** Se pidió cancelar mientras se optimizaban. */
  let cancelled = false;

  /** @returns {Product[]} */
  const products = () => admin.store.getState().products;

  const fileInput = el("input", { className: "visually-hidden", attrs: { type: "file", accept: "image/*", multiple: true, id: "batch-files" } });
  const chooser = el("label", { className: "button button--ghost button--small", text: "Elegir fotos", attrs: { for: "batch-files" } });
  const summary = el("p", { className: "photo-batch__summary", attrs: { role: "status" } });
  const list = el("ul", { className: "photo-batch__list", attrs: { "aria-label": "Fotos del lote" } });
  const replace = el("input", { attrs: { type: "checkbox", id: "batch-replace" } });
  const progress = el("progress", { className: "photo-batch__progress", attrs: { hidden: true, "aria-label": "Fotos optimizadas" } });
  const cancel = el("button", { className: "button button--ghost", text: "Cancelar", attrs: { type: "button" } });
  const apply = el("button", { className: "button", text: "Subir fotos", attrs: { type: "submit", disabled: true } });

  const drop = el("div", { className: "photo-batch__drop" }, [
    el("p", { className: "photo-batch__drop-title", text: "Arrastra aquí las fotos de todos tus productos" }),
    el("p", { className: "photo-batch__help" }, [
      "Cada foto va al producto que nombre su archivo: su código (",
      el("span", { className: "mono", text: "p039.jpg" }),
      ") o su nombre (",
      el("span", { className: "mono", text: "shampoo anticaspa 375 ml.jpg" }),
      "). Si un producto tiene varias, numéralas: ",
      el("span", { className: "mono", text: "p039-2.jpg" }),
      ".",
    ]),
    chooser,
    fileInput,
  ]);

  const options = el("div", { className: "photo-batch__options", attrs: { hidden: true } }, [
    el("label", { className: "photo-batch__check", attrs: { for: "batch-replace" } }, [
      replace,
      el("span", { text: "Quitar las fotos que esos productos ya tienen (las de ejemplo se quitan siempre)" }),
    ]),
  ]);

  const form = el("form", { className: "admin-confirm__body", attrs: { method: "dialog" } }, [
    el("h2", { className: "admin-confirm__title", text: "Fotos en lote", attrs: { id: "batch-title" } }),
    drop,
    summary,
    list,
    options,
    progress,
    el("div", { className: "admin-confirm__actions" }, [cancel, apply]),
  ]);
  const dialog = el("dialog", { className: "dialog admin-confirm admin-confirm--wide photo-batch", attrs: { "aria-labelledby": "batch-title" } }, [form]);

  /**
   * Selector de producto de una foto.
   * @param {BatchPhoto} photo
   * @param {readonly Product[]} sorted  Productos, por nombre.
   * @returns {HTMLSelectElement}
   */
  function productSelect(photo, sorted) {
    const select = el("select", { className: "select photo-batch__select", attrs: { "aria-label": `Producto para ${photo.file.name}` } }, [
      el("option", { text: "No subir esta foto", attrs: { value: "" } }),
      ...sorted.map((product) => el("option", {
        text: `${product.name.trim() === "" ? "Producto nuevo" : product.name} (${product.id})`,
        attrs: { value: product.id, selected: product.id === photo.productId },
      })),
    ]);
    select.addEventListener("change", () => {
      photo.productId = select.value === "" ? null : select.value;
      photo.reason = photo.productId === null ? null : "manual";
      render();
    });
    return select;
  }

  /** Pone al día la lista, el resumen y los botones. */
  function render() {
    const sorted = [...products()].sort((first, second) => first.name.localeCompare(second.name, "es", { sensitivity: "base" }));
    replaceChildren(list, photos.map((photo) => {
      const reason = photo.reason === null ? "sin producto: elígelo, o no se sube" : REASON_TEXT[photo.reason];
      const thumb = el("img", { className: "photo-batch__thumb", attrs: { src: photo.url, alt: "", width: 48, height: 48, loading: "lazy", decoding: "async" } });
      // Un archivo que el navegador no sabe leer deja el hueco vacío, sin el icono de imagen rota.
      thumb.addEventListener("error", () => {
        thumb.dataset.unreadable = "true";
      });
      return el("li", { className: "photo-batch__row", dataset: { assigned: String(photo.productId !== null), reason: photo.reason ?? "none" } }, [
        thumb,
        el("span", { className: "photo-batch__file" }, [
          el("span", { className: "photo-batch__name", text: photo.file.name }),
          el("span", { className: "photo-batch__reason", text: reason }),
        ]),
        productSelect(photo, sorted),
      ]);
    }));

    const assigned = photos.filter((photo) => photo.productId !== null);
    const targets = new Set(assigned.map((photo) => photo.productId)).size;
    /** @type {string[]} */
    const parts = [];
    if (photos.length > 0) {
      parts.push(`${pluralize(photos.length, "foto", "fotos")}: ${assigned.length} con producto (${pluralize(targets, "producto", "productos")}) y ${photos.length - assigned.length} sin producto.`);
    }
    if (rejected > 0) {
      parts.push(`${pluralize(rejected, "archivo no era una foto y se dejó fuera", "archivos no eran fotos y se dejaron fuera")}.`);
    }
    summary.textContent = parts.join(" ");
    // Con fotos ya elegidas, las instrucciones ceden su sitio a la lista.
    drop.dataset.compact = String(photos.length > 0);
    options.hidden = photos.length === 0;
    chooser.textContent = photos.length === 0 ? "Elegir fotos" : "Añadir más fotos";
    apply.textContent = assigned.length === 0 ? "Subir fotos" : `Subir ${pluralize(assigned.length, "foto", "fotos")}`;
    apply.disabled = assigned.length === 0 || busy;
  }

  /**
   * Añade archivos al lote y propone el producto de cada uno.
   * @param {Iterable<File>} files
   * @returns {void}
   */
  function addFiles(files) {
    const known = new Set(photos.map((photo) => fileKey(photo.file)));
    /** @type {File[]} */
    const fresh = [];
    for (const file of files) {
      if (!isPhoto(file)) {
        rejected += 1;
      } else if (!known.has(fileKey(file))) {
        known.add(fileKey(file));
        fresh.push(file);
      }
    }
    const matches = matchPhotos(fresh.map((file) => file.name), products());
    const added = fresh.map((file, index) => ({
      file,
      url: URL.createObjectURL(file),
      productId: matches[index].productId,
      reason: matches[index].reason,
      order: matches[index].order,
    }));

    // Arriba, las que necesitan una decisión; después, juntas las de cada producto y en su orden.
    const names = new Map(products().map((product) => [product.id, product.name]));
    photos = [...photos, ...added].sort((first, second) => {
      if ((first.productId === null) !== (second.productId === null)) {
        return first.productId === null ? -1 : 1;
      }
      const byProduct = (names.get(first.productId ?? "") ?? "").localeCompare(names.get(second.productId ?? "") ?? "", "es", { sensitivity: "base" });
      if (byProduct !== 0) {
        return byProduct;
      }
      return comparePhotoOrder({ fileName: first.file.name, order: first.order }, { fileName: second.file.name, order: second.order });
    });
    render();
  }

  /**
   * Optimiza las fotos con producto y las pone en el catálogo.
   * @returns {Promise<void>}
   */
  async function upload() {
    const byId = new Map(products().map((product) => [product.id, product]));
    // Producto a producto y en su orden: así quedan las rutas ya ordenadas.
    const queue = photos
      .filter((photo) => photo.productId !== null && byId.has(photo.productId))
      .sort((first, second) => {
        if (first.productId !== second.productId) {
          return (first.productId ?? "").localeCompare(second.productId ?? "");
        }
        return comparePhotoOrder({ fileName: first.file.name, order: first.order }, { fileName: second.file.name, order: second.order });
      });

    busy = true;
    cancelled = false;
    progress.hidden = false;
    progress.max = queue.length;
    progress.value = 0;
    for (const control of form.querySelectorAll("select, input")) {
      control.setAttribute("disabled", "");
    }
    chooser.hidden = true;
    apply.disabled = true;
    cancel.textContent = "Cancelar la subida";

    /** @type {Map<string, string[]>} */
    const newPhotos = new Map();
    /** @type {UploadedPhoto[]} */
    const uploaded = [];
    /** Nombres de los archivos que no se pudieron leer. */
    /** @type {string[]} */
    const failures = [];
    let done = 0;
    for (const photo of queue) {
      if (cancelled) {
        break;
      }
      summary.textContent = `Optimizando ${done + 1} de ${queue.length}: ${photo.file.name}`;
      const product = byId.get(photo.productId ?? "");
      if (product === undefined) {
        continue;
      }
      try {
        const result = await processImage(photo.file);
        const fileName = photoFileName(randomSuffix(), result.extension, result.source.opaque);
        const path = `assets/productos/${product.slug || product.id}/${fileName}`;
        addPendingImage(path, result.full, result.thumb, result.zoom);
        newPhotos.set(product.id, [...(newPhotos.get(product.id) ?? []), path]);
        uploaded.push({ name: photo.file.name, facts: result.source });
      } catch {
        // El motivo exacto (formato, peso, archivo dañado) se resume al final en una sola frase.
        failures.push(photo.file.name);
      }
      done += 1;
      progress.value = done;
    }
    busy = false;

    if (cancelled) {
      dialog.close();
      toast.show("Subida cancelada: no se cambió ningún producto.");
      return;
    }

    // Primero se cierra: un aviso mostrado con el diálogo abierto se iría con él.
    const replaceExisting = replace.checked;
    dialog.close();

    // Un solo aviso con el resultado (lo subido y lo que falló): así el botón «Deshacer»
    // no desaparece empujado por otros avisos, que como mucho se ven tres a la vez.
    const count = uploaded.length;
    const failed = failureSentence(failures);
    if (count === 0) {
      toast.show(`No se subió ninguna foto. ${failed}`, { tone: "warning", durationMs: 15000 });
      return;
    }
    const previous = admin.replaceProducts(withNewPhotos(admin.store.getState().products, newPhotos, replaceExisting));
    const placed = `${pluralize(count, "foto puesta", "fotos puestas")} en ${pluralize(newPhotos.size, "producto", "productos")}.`;
    toast.show(`${placed}${failed === "" ? "" : ` ${failed}`} Publica para aplicarlo en la tienda.`, {
      tone: failed === "" ? "success" : "warning",
      durationMs: 15000,
      action: { label: "Deshacer", onClick: () => admin.replaceProducts(previous) },
    });
    // Consejos sobre las fotos (borrosas, no cuadradas): como mucho uno por motivo.
    for (const notice of uploadNotices(uploaded)) {
      toast.show(notice.message, { tone: notice.tone, durationMs: 12000 });
    }
  }

  fileInput.addEventListener("change", () => {
    if (fileInput.files !== null) {
      addFiles(fileInput.files);
    }
    fileInput.value = "";
  });

  // Se puede soltar en cualquier parte del diálogo.
  dialog.addEventListener("dragover", (event) => {
    event.preventDefault();
    dialog.dataset.dragging = "true";
  });
  dialog.addEventListener("dragleave", (event) => {
    if (!dialog.contains(/** @type {Node | null} */ (event.relatedTarget))) {
      delete dialog.dataset.dragging;
    }
  });
  dialog.addEventListener("drop", (event) => {
    event.preventDefault();
    delete dialog.dataset.dragging;
    if (!busy && event.dataTransfer !== null) {
      addFiles(event.dataTransfer.files);
    }
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!busy) {
      void upload();
    }
  });
  cancel.addEventListener("click", () => {
    if (busy) {
      // La foto que se está optimizando termina; las demás ya no empiezan.
      cancelled = true;
      cancel.textContent = "Cancelando…";
      cancel.disabled = true;
      return;
    }
    dialog.close();
  });
  // Esc, con la subida en marcha, cancela la subida en vez de cerrar a medias.
  dialog.addEventListener("cancel", (event) => {
    if (busy) {
      event.preventDefault();
      cancel.click();
    }
  });
  dialog.addEventListener("close", () => {
    for (const photo of photos) {
      URL.revokeObjectURL(photo.url);
    }
    dialog.remove();
  });

  render();
  document.body.appendChild(dialog);
  dialog.showModal();
}

/**
 * Conecta el botón de la barra lateral.
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @returns {void}
 */
export function initPhotoBatch(admin, toast) {
  const button = requireElement("[data-photo-batch]", HTMLButtonElement);
  button.addEventListener("click", () => openPhotoBatchDialog(admin, toast));
}
