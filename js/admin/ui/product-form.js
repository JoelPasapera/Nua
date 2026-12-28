// @ts-check

/**
 * @file Formulario de edición de un producto.
 * Responsabilidad única: mostrar el producto seleccionado en un formulario y
 * aplicar cada cambio al estado del panel en el momento (sin botón por
 * producto: el guardado es global, en save-panel.js).
 *
 * El formulario se reconstruye solo al cambiar de producto, para no perder el
 * foco mientras se escribe.
 */

import { hasOwnPrices, regularPriceOf, shownPriceText } from "../../domain/line-price.js";
import { formatSaleEnd, isValidDate, todayInLima } from "../../domain/sale-window.js";
import { el, requireElement, replaceChildren } from "../../lib/dom.js";
import { discountPercent, formatMoney } from "../../lib/format.js";
import { DEFAULT_BRAND } from "../catalog-serializer.js";
import { IDEAL_SIDE, SHARP_SIDE } from "../media/photo-advice.js";
import { centsToInput, parseSoles } from "../money-input.js";
import { createImageManager } from "./image-manager.js";
import { createVariantsEditor } from "./variants-editor.js";
import { createWholesaleEditor } from "./wholesale-editor.js";
import { createSpecsEditor } from "./specs-editor.js";
import { askNewCategory } from "./category-dialog.js";
import { categoryOptions } from "./category-options.js";
import { confirmAction } from "./confirm-dialog.js";

/** @typedef {import("../../types.js").Product} Product */
/** @typedef {import("../../types.js").Category} Category */
/** @typedef {import("../admin-state.js").AdminStore} AdminStore */
/** @typedef {import("../../ui/toast.js").Toaster} Toaster */

/** Ayuda de la sección de fotos: la medida recomendada y qué pasa con cada tipo de foto. */
const PHOTOS_HELP = "La foto principal es la que se ve en la tarjeta de la tienda: si vendes varios tipos, "
  + "usa una foto de todos juntos. Para cambiarla, sube otra y pulsa «Hacer principal» debajo de ella. "
  + `Lo ideal: cuadradas, de ${IDEAL_SIDE} × ${IDEAL_SIDE} px (mínimo ${SHARP_SIDE}). `
  + "Sirven afiches y fotos con fondo blanco. El panel las optimiza solo.";

/* ---------------------------- Utilidades de campos ---------------------------- */

/**
 * Dirección de un producto en la tienda, como se ve en el navegador.
 * @param {string} slug
 * @returns {string} "/p/jabon-de-avena"
 */
function productPath(slug) {
  return `/p/${slug}`;
}

/**
 * Campo con etiqueta, ayuda opcional y control.
 * @param {string} id
 * @param {string} label
 * @param {HTMLElement} control
 * @param {string} [hint]
 * @param {boolean} [wide]
 * @returns {HTMLElement}
 */
function field(id, label, control, hint, wide = false) {
  control.id = id;
  if (hint !== undefined) {
    control.setAttribute("aria-describedby", `${id}-hint`);
  }
  return el("div", { className: wide ? "field field--wide" : "field" }, [
    el("label", { className: "field__label", text: label, attrs: { for: id } }),
    control,
    hint === undefined ? null : el("p", { className: "field__hint", text: hint, attrs: { id: `${id}-hint` } }),
  ]);
}

/**
 * @param {string} title
 * @param {string} description
 * @param {(HTMLElement | null)[]} children
 * @param {string} tourKey  Marca que usa el tutorial para señalar la sección.
 * @returns {HTMLElement}
 */
function section(title, description, children, tourKey) {
  return el("section", { className: "editor-section", dataset: { tour: tourKey } }, [
    el("header", { className: "editor-section__head" }, [
      el("h3", { className: "editor-section__title", text: title }),
      el("p", { className: "editor-section__desc", text: description }),
    ]),
    el("div", { className: "editor-section__body" }, children),
  ]);
}

/**
 * Pone o quita una marca opcional del producto. Quitarla borra la clave: en el
 * catálogo solo se escribe lo que está puesto.
 * @param {Product} product
 * @param {"featured" | "hidden"} mark
 * @param {boolean} on
 * @returns {Product}
 */
function withMark(product, mark, on) {
  const next = { ...product };
  if (on) {
    next[mark] = true;
  } else {
    delete next[mark];
  }
  return next;
}

/**
 * Casilla con título y explicación, para las opciones de «Visibilidad».
 * @param {HTMLInputElement} input
 * @param {string} title
 * @param {string} explanation
 * @returns {HTMLElement}
 */
function markToggle(input, title, explanation) {
  return el("label", { className: "settings-toggle field--wide", attrs: { for: input.id } }, [
    input,
    el("span", {}, [
      el("strong", { text: title }),
      el("span", { className: "field__optional", text: explanation }),
    ]),
  ]);
}

/* ---------------------------- Formulario ---------------------------- */

/**
 * @param {AdminStore} admin
 * @param {Toaster} toast
 * @returns {void}
 */
export function initProductForm(admin, toast) {
  const container = requireElement("[data-editor]", HTMLElement);

  /**
   * Pone al día los enlaces del formulario abierto: «Ver en la tienda» y la
   * línea con la dirección del producto (null si no hay ningún formulario).
   * @type {(() => void) | null}
   */
  let refreshStoreLink = null;

  /**
   * @param {Product} product
   * @returns {HTMLElement}
   */
  function build(product) {
    const id = product.id;
    /** @param {(p: Product) => Product} change */
    const update = (change) => admin.updateProduct(id, change);
    const current = () => admin.store.getState().products.find((item) => item.id === id) ?? product;

    /* ---- Encabezado ---- */
    const title = el("h2", { className: "editor__title", text: product.name === "" ? "Producto nuevo" : product.name });
    // Solo un producto ya publicado tiene página en la tienda; un borrador la tendrá al publicarlo.
    const storeLink = el("a", { className: "link-button", text: "Ver en la tienda", attrs: { target: "_blank", rel: "noopener" } });
    // Un producto oculto no tiene página: en lugar del enlace, se dice por qué.
    const hiddenNote = el("p", { className: "editor__hidden-note", text: "Oculto: no aparece en la tienda.", attrs: { hidden: true } });

    /* ---- Dirección del producto ----
       El enlace de un borrador sigue al nombre; el de un producto publicado no
       cambia solo (ya puede estar compartido). Si quedó mal —una sola letra, un
       nombre antiguo— aquí se puede rehacer con el nombre actual, confirmándolo. */
    const linkPath = el("span", { className: "product-link__path mono" });
    const linkRenew = el("button", {
      className: "link-button",
      text: "Usar el nombre actual en el enlace",
      attrs: { type: "button" },
      on: { click: () => void renewLink() },
    });
    const linkRow = el("p", { className: "field__hint product-link" }, ["Enlace en la tienda: ", linkPath, linkRenew]);

    /** Confirma y rehace el enlace del producto con su nombre actual. */
    async function renewLink() {
      const before = current().slug;
      const after = admin.slugFromName(id);
      const ok = await confirmAction({
        title: "Cambiar el enlace del producto",
        message: `El enlace pasará de ${productPath(before)} a ${productPath(after)}. El anterior dejará de abrir este producto: si ya lo compartiste, comparte el nuevo después de publicar.`,
        confirmLabel: "Cambiar el enlace",
      });
      if (ok && admin.regenerateSlug(id)) {
        refreshStoreLink?.();
        toast.show(`El enlace ahora es ${productPath(current().slug)}. Se aplica al publicar.`, { tone: "success" });
      }
    }

    refreshStoreLink = () => {
      const slug = current().slug;
      const isHidden = current().hidden === true;
      storeLink.href = `index.html#/producto/${encodeURIComponent(slug)}`;
      storeLink.hidden = admin.isDraft(id) || isHidden;
      hiddenNote.hidden = !isHidden;
      linkRow.hidden = slug === "";
      linkPath.textContent = productPath(slug);
      linkRenew.hidden = admin.isDraft(id) || admin.slugFromName(id) === slug;
    };
    refreshStoreLink();

    /* ---- Datos básicos ---- */
    const nameInput = el("input", { className: "input", attrs: { type: "text", value: product.name, maxlength: 90, required: true, placeholder: "Por ejemplo, Jabón de avena 100 g" } });
    nameInput.addEventListener("input", () => {
      // El enlace de un borrador sigue al nombre (admin-state.js); el de uno publicado no cambia.
      update((p) => ({ ...p, name: nameInput.value }));
      title.textContent = nameInput.value.trim() === "" ? "Producto nuevo" : nameInput.value;
      refreshStoreLink?.();
    });
    const nameField = field("f-name", "Nombre", nameInput, undefined, true);
    nameField.append(linkRow);

    const categorySelect = el("select", { className: "select" }, categoryOptions(admin.store.getState().categories, product.category));
    categorySelect.addEventListener("change", () => update((p) => ({ ...p, category: categorySelect.value })));

    const newCategory = el("button", {
      className: "link-button",
      text: "Nueva categoría",
      attrs: { type: "button" },
      on: {
        click: async () => {
          const created = await askNewCategory(admin.store.getState().categories, admin.addCategory);
          if (created === null) {
            return;
          }
          replaceChildren(categorySelect, categoryOptions(admin.store.getState().categories, created.id));
          categorySelect.value = created.id;
          update((p) => ({ ...p, category: created.id }));
          toast.show(`Categoría «${created.name}» creada.`, { tone: "success" });
        },
      },
    });

    const brands = [...new Set(admin.store.getState().products.map((item) => item.brand))].sort();
    const brandInput = el("input", { className: "input", attrs: { type: "text", value: product.brand, list: "brand-options", maxlength: 40 } });
    brandInput.addEventListener("input", () => update((p) => ({ ...p, brand: brandInput.value })));

    const descriptionInput = el("textarea", { className: "input textarea", attrs: { rows: 4, maxlength: 600, placeholder: "Qué es, para qué sirve y qué lo hace especial." } });
    descriptionInput.value = product.description;
    descriptionInput.addEventListener("input", () => update((p) => ({ ...p, description: descriptionInput.value })));

    /* ---- Precio y stock ---- */
    const priceInput = el("input", { className: "input mono", attrs: { type: "text", inputmode: "decimal", value: product.price > 0 ? centsToInput(product.price) : "", placeholder: "0.00" } });
    const beforeInput = el("input", { className: "input mono", attrs: { type: "text", inputmode: "decimal", value: product.compareAt === undefined ? "" : centsToInput(product.compareAt), placeholder: "Vacío si no está en oferta" } });
    const endsInput = el("input", {
      className: "input mono",
      attrs: { type: "date", min: todayInLima(), value: product.saleEndsAt ?? "", disabled: product.compareAt === undefined },
    });
    const priceNote = el("p", { className: "price-note", attrs: { "aria-live": "polite" } });

    // Precio por mayor: escalones «desde N unidades, S/ X cada una».
    const wholesale = createWholesaleEditor({
      tiers: product.wholesale ?? [],
      getRegularPrice: () => regularPriceOf(current()),
      onChange: (tiers) => update((p) => {
        const next = { ...p };
        if (tiers.length > 0) {
          next.wholesale = tiers;
        } else {
          // Sin escalones no hay precio por mayor: la clave se quita, no se deja vacía.
          delete next.wholesale;
        }
        return next;
      }),
    });

    const refreshPriceNote = () => {
      // El precio por mayor se compara con el precio normal: si este cambia, se vuelve a comprobar.
      wholesale.refresh();
      const p = current();
      if (p.price <= 0) {
        priceNote.textContent = "";
      } else if (p.compareAt !== undefined && p.compareAt > p.price) {
        const ends = p.saleEndsAt === undefined
          ? " Sin fecha de fin: dura hasta que la quites."
          : ` Termina el ${formatSaleEnd(p.saleEndsAt)}; al día siguiente vuelve solo a ${formatMoney(p.compareAt)}.`;
        priceNote.textContent = `En la tienda: ${formatMoney(p.price)}, antes ${formatMoney(p.compareAt)} (rebaja de ${discountPercent(p.price, p.compareAt)} %).${ends}`;
      } else {
        priceNote.textContent = `En la tienda: ${formatMoney(p.price)}.`;
      }
      // Con variantes de precio propio, la tarjeta no anuncia este precio sino el más bajo.
      if (p.price > 0 && hasOwnPrices(p)) {
        priceNote.textContent += ` Hay variantes con precio propio: la tarjeta anuncia «${shownPriceText(p, formatMoney)}».`;
      }
    };

    priceInput.addEventListener("input", () => {
      const cents = parseSoles(priceInput.value);
      priceInput.toggleAttribute("aria-invalid", priceInput.value.trim() !== "" && cents === null);
      update((p) => ({ ...p, price: cents ?? 0 }));
      refreshPriceNote();
    });
    beforeInput.addEventListener("input", () => {
      const cents = parseSoles(beforeInput.value);
      beforeInput.toggleAttribute("aria-invalid", beforeInput.value.trim() !== "" && cents === null);
      update((p) => {
        const next = { ...p };
        if (cents === null || cents === 0) {
          // Sin precio anterior no hay oferta, y tampoco fecha de fin.
          delete next.compareAt;
          delete next.saleEndsAt;
        } else {
          next.compareAt = cents;
        }
        return next;
      });
      endsInput.disabled = current().compareAt === undefined;
      if (endsInput.disabled) {
        endsInput.value = "";
      }
      refreshPriceNote();
    });
    endsInput.addEventListener("input", () => {
      update((p) => {
        const next = { ...p };
        if (isValidDate(endsInput.value)) {
          next.saleEndsAt = endsInput.value;
        } else {
          delete next.saleEndsAt;
        }
        return next;
      });
      refreshPriceNote();
    });
    refreshPriceNote();

    const stockInput = el("input", { className: "input mono", attrs: { type: "number", min: 0, step: 1, inputmode: "numeric", value: product.stock } });
    stockInput.addEventListener("input", () => {
      const value = Math.max(0, Math.floor(Number(stockInput.value) || 0));
      update((p) => ({ ...p, stock: value }));
    });

    /* ---- Visibilidad: destacado y oculto ---- */
    const featuredInput = el("input", { attrs: { id: "f-featured", type: "checkbox", checked: product.featured === true } });
    featuredInput.addEventListener("change", () => update((p) => withMark(p, "featured", featuredInput.checked)));
    const hiddenInput = el("input", { attrs: { id: "f-hidden", type: "checkbox", checked: product.hidden === true } });
    hiddenInput.addEventListener("change", () => {
      update((p) => withMark(p, "hidden", hiddenInput.checked));
      refreshStoreLink?.();
    });

    /* ---- Fotos y variantes (se avisan entre sí) ---- */
    const variants = createVariantsEditor({
      variantName: product.variantName,
      variants: product.variants,
      images: product.images,
      onChange: (variantName, list) => {
        update((p) => ({ ...p, variantName, variants: list }));
        // El precio anunciado depende de los precios propios de las variantes.
        refreshPriceNote();
      },
      // La foto de una variante sube a las del producto, al final: la principal no cambia.
      uploadPhoto: (file) => images.addPhoto(file),
    });

    const images = createImageManager({
      images: product.images,
      folderName: () => current().slug || current().id,
      onChange: (list) => {
        update((p) => ({ ...p, images: list }));
        variants.setImages(list);
      },
      onError: (message) => toast.show(message, { tone: "warning", durationMs: 7000 }),
      // Un consejo se lee con calma: dura más que un aviso corriente.
      onNotice: (notice) => toast.show(notice.message, { tone: notice.tone, durationMs: 12000 }),
    });

    /* ---- Buscador ---- */
    const tagsInput = el("input", { className: "input", attrs: { type: "text", value: product.tags.join(", "), placeholder: "jabón, artesanal, lavanda" } });
    tagsInput.addEventListener("input", () => {
      const tags = tagsInput.value.split(",").map((tag) => tag.trim()).filter((tag) => tag !== "");
      update((p) => ({ ...p, tags }));
    });

    /* ---- Acciones ---- */
    const duplicate = el("button", {
      className: "button button--ghost button--small",
      text: "Duplicar",
      attrs: { type: "button" },
      on: {
        click: () => {
          admin.duplicateProduct(id);
          toast.show("Producto duplicado. Cambia lo que haga falta.", { tone: "success" });
        },
      },
    });
    const remove = el("button", {
      className: "button button--danger button--small",
      text: "Eliminar",
      attrs: { type: "button" },
      on: {
        click: async () => {
          const name = current().name.trim() === "" ? "este producto" : `«${current().name}»`;
          const ok = await confirmAction({
            title: "Eliminar producto",
            message: `Se quitará ${name} del catálogo cuando guardes. Sus fotos se pueden borrar de la carpeta al guardar.`,
            confirmLabel: "Eliminar producto",
            danger: true,
          });
          if (ok) {
            admin.removeProduct(id);
          }
        },
      },
    });

    return el("form", { className: "editor", attrs: { novalidate: true, "aria-labelledby": "editor-title" } }, [
      el("header", { className: "editor__head" }, [
        el("div", {}, [el("p", { className: "editor__eyebrow mono", text: product.id }), title, storeLink, hiddenNote]),
        el("div", { className: "editor__actions" }, [duplicate, remove]),
      ]),

      // Hueco para lo que conviene revisar de este producto: lo rellena product-notes.js.
      el("aside", { className: "product-notes", attrs: { hidden: true, "aria-label": "Conviene revisar" }, dataset: { productNotes: product.id } }),

      section("Fotos", PHOTOS_HELP, [images.element], "fotos"),

      section("Datos del producto", "Lo que verá el cliente en la tarjeta y en la ficha.", [
        nameField,
        el("div", { className: "field" }, [
          el("label", { className: "field__label", text: "Categoría", attrs: { for: "f-category" } }),
          Object.assign(categorySelect, { id: "f-category" }),
          newCategory,
        ]),
        field("f-brand", "Marca o línea", brandInput, `Sirve como filtro en la tienda. Si la dejas vacía sale como «${DEFAULT_BRAND}»: si el producto es de otra marca, escríbela.`),
        el("datalist", { attrs: { id: "brand-options" } }, brands.map((brand) => el("option", { attrs: { value: brand } }))),
        field("f-description", "Descripción", descriptionInput, undefined, true),
      ], "datos"),

      section("Precio y stock", "Escribe los precios en soles. Para poner un producto en oferta, llena el precio anterior.", [
        field("f-price", "Precio (S/)", priceInput),
        field("f-before", "Precio anterior (S/)", beforeInput),
        field("f-ends", "La oferta termina", endsInput, "Opcional. Pasado ese día vuelve solo el precio anterior."),
        field("f-stock", "Unidades disponibles", stockInput, "Con 0 aparece como agotado."),
        el("div", { className: "field field--wide" }, [priceNote]),
        wholesale.element,
      ], "precio"),

      section("Variantes", "Si vendes el mismo producto en varios tipos, aromas o presentaciones, añádelos aquí con su nombre y su foto.", [variants.element], "variantes"),

      section("Visibilidad", "Dónde aparece este producto en la tienda.", [
        markToggle(featuredInput, "Destacar", "Sale entre los primeros de la portada y de su categoría. Úsalo en pocos productos: si todos destacan, ninguno destaca."),
        markToggle(hiddenInput, "Ocultar de la tienda", "No aparece en la tienda ni en el buscador, y no se puede pedir. Sirve para preparar un producto con calma o retirarlo un tiempo sin borrarlo."),
      ], "visibilidad"),

      section("Características", "Aparecen como ficha técnica: contenido, ingredientes, modo de uso…", [createSpecsEditor(product.specs, (specs) => update((p) => ({ ...p, specs })))], "caracteristicas"),

      section("Búsqueda", "Palabras con las que te pueden buscar, separadas por comas.", [field("f-tags", "Palabras clave", tagsInput, undefined, true)], "busqueda"),
    ]);
  }

  /** @param {string | null} selectedId */
  function show(selectedId) {
    const product = admin.selected();
    if (selectedId === null || product === null) {
      refreshStoreLink = null;
      replaceChildren(container, [
        el("div", { className: "editor-empty" }, [
          el("p", { className: "editor-empty__title", text: "No hay ningún producto seleccionado." }),
          el("p", { text: "Elige uno de la lista o crea uno nuevo." }),
          el("button", { className: "button", text: "Nuevo producto", attrs: { type: "button" }, on: { click: () => admin.addProduct() } }),
        ]),
      ]);
      return;
    }
    replaceChildren(container, [build(product)]);
    container.scrollTop = 0;
  }

  // También al cambiar varios productos a la vez (revisión), para no mostrar datos viejos.
  admin.store.select((state) => ({ id: state.selectedId, revision: state.revision }), ({ id }) => show(id), { shallow: true });

  // Al publicar, el producto abierto deja de ser borrador: aparecen sus enlaces sin tener que volver a abrirlo.
  admin.store.select((state) => state.savedAt, () => refreshStoreLink?.(), { immediate: false });
}
