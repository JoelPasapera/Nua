// @ts-check

/**
 * @file Gestor de fotos de un producto.
 * Responsabilidad única: subir fotos (arrastrando o eligiendo archivos),
 * ordenarlas, elegir la principal y quitarlas.
 *
 * La primera foto es la principal: se usa en las tarjetas del catálogo. La
 * segunda aparece al pasar el cursor por la tarjeta.
 *
 * Cada foto se enseña como la verá el cliente (un afiche o una foto con fondo
 * llenan su recuadro), y al subirlas se avisa si alguna quedará borrosa o no
 * es cuadrada (media/photo-advice.js).
 */

import { photoFileName } from "../../domain/photo-name.js";
import { el, replaceChildren } from "../../lib/dom.js";
import { watchPhotoBackdrop } from "../../ui/components/photo-backdrop.js";
import { processImage } from "../image-processor.js";
import { addPendingImage, displayUrl, thumbOf } from "../image-store.js";
import { IDEAL_SIDE, uploadNotices } from "../media/photo-advice.js";
import { randomSuffix } from "../slug.js";

/** @typedef {import("../media/photo-advice.js").UploadedPhoto} UploadedPhoto */
/** @typedef {import("../media/photo-advice.js").UploadNotice} UploadNotice */

/**
 * @typedef {Object} ImageManagerOptions
 * @property {string[]} images
 * @property {() => string} folderName       Carpeta donde guardar las fotos nuevas.
 * @property {(images: string[]) => void} onChange
 * @property {(message: string) => void} onError
 * @property {(notice: UploadNotice) => void} onNotice  Consejo sobre las fotos recién subidas (no es un error).
 */

/**
 * @typedef {Object} ImageManager
 * @property {HTMLElement} element
 * @property {(file: File) => Promise<string | null>} addPhoto  Sube una sola foto al final de la
 *   galería y devuelve su ruta (null si no se pudo). La usan las variantes para subir su foto propia.
 */

/**
 * @param {ImageManagerOptions} options
 * @returns {ImageManager}
 */
export function createImageManager(options) {
  let images = [...options.images];
  let processing = 0;

  const grid = el("ul", { className: "image-manager__grid", attrs: { "aria-label": "Fotos del producto" } });
  const input = el("input", {
    className: "visually-hidden",
    attrs: { type: "file", accept: "image/*", multiple: true, id: "image-input" },
  });
  const dropzone = el("label", { className: "image-manager__drop", attrs: { for: "image-input" } }, [
    el("span", { className: "image-manager__drop-icon", text: "+", attrs: { "aria-hidden": "true" } }),
    el("span", { className: "image-manager__drop-title", text: "Subir fotos" }),
    el("span", { className: "image-manager__drop-hint", text: `Arrastra aquí o haz clic. JPG, PNG o WebP. Ideal: cuadrada, ${IDEAL_SIDE} × ${IDEAL_SIDE} px.` }),
  ]);

  /** @param {string[]} next */
  function commit(next) {
    images = next;
    options.onChange([...images]);
    render();
  }

  /**
   * Mueve una foto de posición.
   * @param {number} from
   * @param {number} to
   */
  function move(from, to) {
    if (to < 0 || to >= images.length) {
      return;
    }
    const next = [...images];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    commit(next);
  }

  /**
   * @param {string} path
   * @param {number} index
   * @returns {HTMLLIElement}
   */
  function createTile(path, index) {
    const isMain = index === 0;
    const label = isMain ? "Foto principal" : `Foto ${index + 1}`;

    const photo = el("img", { className: "product-img", attrs: { src: displayUrl(thumbOf(path)), alt: label, width: 180, height: 180, loading: "lazy" } });
    // Se ve como en la tienda: un afiche o una foto con fondo llenan el recuadro; un recorte queda sobre el papel.
    watchPhotoBackdrop(photo);

    return el("li", { className: isMain ? "image-tile image-tile--main" : "image-tile" }, [
      el("span", { className: "image-tile__frame", dataset: { photoFrame: "" } }, [photo]),
      el("span", { className: "image-tile__badge mono", text: isMain ? "Principal" : String(index + 1) }),
      el("div", { className: "image-tile__actions" }, [
        el("button", {
          className: "image-tile__btn",
          text: "←",
          attrs: { type: "button", disabled: index === 0, "aria-label": `Mover ${label.toLowerCase()} a la izquierda` },
          on: { click: () => move(index, index - 1) },
        }),
        isMain
          ? null
          : el("button", {
            className: "image-tile__btn image-tile__btn--text",
            text: "Hacer principal",
            attrs: { type: "button", "aria-label": `Usar ${label.toLowerCase()} como principal` },
            on: { click: () => move(index, 0) },
          }),
        el("button", {
          className: "image-tile__btn",
          text: "→",
          attrs: { type: "button", disabled: index === images.length - 1, "aria-label": `Mover ${label.toLowerCase()} a la derecha` },
          on: { click: () => move(index, index + 1) },
        }),
        el("button", {
          className: "image-tile__btn image-tile__btn--danger",
          text: "Quitar",
          attrs: { type: "button", "aria-label": `Quitar ${label.toLowerCase()}` },
          on: { click: () => commit(images.filter((_, i) => i !== index)) },
        }),
      ]),
    ]);
  }

  function render() {
    const tiles = images.map(createTile);
    /** @type {HTMLElement[]} */
    const placeholders = Array.from({ length: processing }, () =>
      el("li", { className: "image-tile image-tile--loading", attrs: { "aria-label": "Procesando foto" } }, [
        el("span", { className: "image-tile__spinner", attrs: { "aria-hidden": "true" } }),
        el("span", { className: "image-tile__loading-text", text: "Optimizando…" }),
      ]),
    );
    replaceChildren(grid, [...tiles, ...placeholders, el("li", { className: "image-tile image-tile--drop" }, [dropzone])]);
  }

  /**
   * Optimiza una foto y la añade al final de la galería.
   * @param {File} file
   * @returns {Promise<{ path: string, uploaded: UploadedPhoto } | null>} null si no se pudo (ya avisado).
   */
  async function addOne(file) {
    processing += 1;
    render();
    try {
      const result = await processImage(file);
      // El nombre guarda si la foto trae fondo propio: la tienda la pinta a sangre sin tener que mirarla antes.
      const fileName = photoFileName(randomSuffix(), result.extension, result.source.opaque);
      const path = `assets/productos/${options.folderName()}/${fileName}`;
      addPendingImage(path, result.full, result.thumb, result.zoom);
      images = [...images, path];
      options.onChange([...images]);
      return { path, uploaded: { name: file.name, facts: result.source } };
    } catch (error) {
      options.onError(error instanceof Error ? error.message : String(error));
      return null;
    } finally {
      processing -= 1;
      render();
    }
  }

  /**
   * Avisa de lo que convenga mejorar en las fotos recién subidas: como mucho un
   * aviso por motivo, aunque se suban muchas.
   * @param {UploadedPhoto[]} uploaded
   */
  function adviseOn(uploaded) {
    for (const notice of uploadNotices(uploaded)) {
      options.onNotice(notice);
    }
  }

  /**
   * Optimiza y añade varias fotos, en orden.
   * @param {FileList | File[]} fileList
   */
  async function addFiles(fileList) {
    const files = [...fileList].filter((file) => file.type.startsWith("image/") || file.name !== "");

    /** @type {UploadedPhoto[]} */
    const uploaded = [];
    for (const file of files) {
      const added = await addOne(file);
      if (added !== null) {
        uploaded.push(added.uploaded);
      }
    }
    adviseOn(uploaded);
  }

  input.addEventListener("change", () => {
    if (input.files !== null && input.files.length > 0) {
      void addFiles(input.files);
    }
    input.value = "";
  });

  const element = el("div", { className: "image-manager" }, [grid, input]);

  // Arrastrar y soltar en toda la zona de fotos.
  element.addEventListener("dragover", (event) => {
    event.preventDefault();
    element.dataset.dragging = "true";
  });
  element.addEventListener("dragleave", (event) => {
    if (event.target === element || !element.contains(/** @type {Node | null} */ (event.relatedTarget))) {
      delete element.dataset.dragging;
    }
  });
  element.addEventListener("drop", (event) => {
    event.preventDefault();
    delete element.dataset.dragging;
    if (event.dataTransfer !== null && event.dataTransfer.files.length > 0) {
      void addFiles(event.dataTransfer.files);
    }
  });

  render();
  return {
    element,
    async addPhoto(file) {
      const added = await addOne(file);
      if (added === null) {
        return null;
      }
      adviseOn([added.uploaded]);
      return added.path;
    },
  };
}
