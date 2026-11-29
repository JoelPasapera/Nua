// @ts-check

/**
 * @file Plan de importación desde una hoja (Excel o CSV).
 * Responsabilidad única: reconocer las columnas, leer precios, stock y
 * fechas escritos de muchas formas, emparejar cada fila con un producto
 * existente (por código o por nombre) y decidir qué se actualiza, qué se crea
 * y qué filas se ignoran, con el motivo. Funciones puras: se prueban en Node.
 */

import { isValidDate } from "../../domain/sale-window.js";
import { normalizeText } from "../../lib/text.js";
import { blankProduct } from "../admin-state.js";
import { nextProductId, slugify, uniqueSlug } from "../slug.js";

/** @typedef {import("../../types.js").Product} Product */
/** @typedef {import("../../types.js").Category} Category */

/**
 * @typedef {"code" | "name" | "price" | "compareAt" | "saleEndsAt" | "stock" | "category" | "brand" | "description"} Field
 */

/** @typedef {Record<Field, number>} ColumnMapping  Índice de columna de cada dato, o −1 si no está. */

/**
 * Nombres con los que suele venir cada columna (sin tildes, en minúsculas).
 * El orden de FIELDS importa: «descripción» se toma como nombre solo si no hay
 * una columna de nombre más clara.
 * @type {ReadonlyArray<[Field, readonly string[]]>}
 */
const SYNONYMS = [
  ["code", ["codigo", "cod", "sku", "id", "codigo interno", "cod producto", "referencia", "ref"]],
  ["compareAt", ["precio anterior", "precio normal", "precio regular", "precio lista", "precio de lista", "antes", "precio antes"]],
  ["saleEndsAt", ["oferta hasta", "fin de oferta", "fin oferta", "vence oferta", "oferta vence", "hasta"]],
  ["price", ["precio", "precio venta", "precio de venta", "pvp", "precio unitario", "p venta", "precio final", "precio oferta", "p unit", "precio s", "precio soles"]],
  ["stock", ["stock", "cantidad", "unidades", "existencias", "inventario", "saldo", "cant", "disponible"]],
  ["category", ["categoria", "familia", "rubro", "tipo", "departamento", "seccion", "subcategoria"]],
  ["brand", ["marca", "linea", "fabricante"]],
  ["name", ["nombre", "producto", "nombre del producto", "articulo", "nombre producto", "item", "detalle del producto"]],
  ["description", ["descripcion", "detalle", "descripcion larga", "notas"]],
];

/** Etiquetas para mostrar cada dato en la interfaz. */
/** @type {Readonly<Record<Field, string>>} */
export const FIELD_LABELS = Object.freeze({
  code: "Código",
  name: "Nombre",
  price: "Precio",
  compareAt: "Precio anterior (oferta)",
  saleEndsAt: "Oferta hasta",
  stock: "Stock",
  category: "Categoría",
  brand: "Marca",
  description: "Descripción",
});

/** @type {readonly Field[]} */
export const FIELDS = Object.freeze(["code", "name", "price", "compareAt", "saleEndsAt", "stock", "category", "brand", "description"]);

/**
 * Texto comparable: sin tildes, minúsculas, sin signos y con espacios simples.
 * @param {string} text
 * @returns {string}
 */
export function comparable(text) {
  return normalizeText(text).replace(/[^a-z0-9]+/g, " ").trim();
}

/** @returns {ColumnMapping} */
function emptyMapping() {
  return { code: -1, name: -1, price: -1, compareAt: -1, saleEndsAt: -1, stock: -1, category: -1, brand: -1, description: -1 };
}

/**
 * Reconoce las columnas de un encabezado.
 * @param {readonly string[]} headers
 * @returns {ColumnMapping}
 */
export function detectColumns(headers) {
  const mapping = emptyMapping();
  const normalized = headers.map(comparable);
  /** @type {Set<number>} */
  const used = new Set();

  // Primero coincidencias exactas, luego encabezados que empiezan por el sinónimo («Precio S/» → precio).
  for (const exact of [true, false]) {
    for (const [field, names] of SYNONYMS) {
      if (mapping[field] !== -1) {
        continue;
      }
      const index = normalized.findIndex((header, i) =>
        !used.has(i) && header !== "" && names.some((name) => (exact ? header === name : header.startsWith(`${name} `))));
      if (index !== -1) {
        mapping[field] = index;
        used.add(index);
      }
    }
  }
  // Sin columna de nombre, la «descripción» suele ser el nombre (listas de proveedores).
  if (mapping.name === -1 && mapping.description !== -1) {
    mapping.name = mapping.description;
    mapping.description = -1;
  }
  return mapping;
}

/**
 * Busca la fila de encabezados entre las primeras (a veces hay un título arriba).
 * @param {readonly (readonly string[])[]} rows
 * @returns {number} Índice de la fila, o −1.
 */
export function findHeaderRow(rows) {
  const limit = Math.min(rows.length, 10);
  for (let index = 0; index < limit; index += 1) {
    const mapping = detectColumns(rows[index]);
    if (mapping.name !== -1 && (mapping.price !== -1 || mapping.stock !== -1 || mapping.code !== -1)) {
      return index;
    }
  }
  return -1;
}

/**
 * Lee un precio en soles y lo devuelve en céntimos.
 * Acepta "S/ 14.50", "S/.14,50", "14,5", "1,234.50", "1.234,50" y números de Excel.
 * @param {string} text
 * @returns {number | null}
 */
export function parsePrice(text) {
  let clean = text.replace(/s\/\.?/gi, "").replace(/[^\d.,-]/g, "");
  if (clean === "" || clean === "-") {
    return null;
  }
  const lastComma = clean.lastIndexOf(",");
  const lastDot = clean.lastIndexOf(".");
  if (lastComma !== -1 && lastDot !== -1) {
    // Ambos: el último es el decimal y el otro separa miles.
    const decimal = lastComma > lastDot ? "," : ".";
    const thousands = decimal === "," ? "." : ",";
    clean = clean.split(thousands).join("").replace(decimal, ".");
  } else if (lastComma !== -1) {
    // Solo comas: decimal si tiene 1 o 2 cifras detrás ("14,5"); si no, miles ("1,234").
    clean = /,\d{1,2}$/.test(clean) && clean.indexOf(",") === lastComma ? clean.replace(",", ".") : clean.split(",").join("");
  } else if (clean.indexOf(".") !== lastDot) {
    // Varios puntos ("1.234.500"): separan miles.
    clean = clean.split(".").join("");
  }
  const value = Number(clean);
  if (!Number.isFinite(value) || value < 0) {
    return null;
  }
  return Math.round(value * 100);
}

/**
 * Stock: el primer número entero que aparezca ("12 und" → 12).
 * @param {string} text
 * @returns {number | null}
 */
export function parseStock(text) {
  const match = /-?\d+(?:[.,]\d+)?/.exec(text.replace(/\s/g, ""));
  if (match === null) {
    return null;
  }
  const value = Math.floor(Number(match[0].replace(",", ".")));
  return Number.isFinite(value) ? Math.max(0, value) : null;
}

/**
 * Fecha "AAAA-MM-DD" desde "2026-12-06", "06/12/2026" (día/mes/año) o un número de fecha de Excel.
 * @param {string} text
 * @returns {string | null}
 */
export function parseDate(text) {
  const value = text.trim();
  if (isValidDate(value)) {
    return value;
  }
  const local = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value);
  if (local !== null) {
    const date = `${local[3]}-${local[2].padStart(2, "0")}-${local[1].padStart(2, "0")}`;
    return isValidDate(date) ? date : null;
  }
  // Excel guarda las fechas como días desde el 30/12/1899.
  if (/^\d{5}(\.\d+)?$/.test(value)) {
    const days = Math.floor(Number(value));
    return new Date(Date.UTC(1899, 11, 30 + days)).toISOString().slice(0, 10);
  }
  return null;
}

/**
 * Busca una categoría por nombre: "Shampoo" o "Cuidado del cabello > Shampoo".
 * @param {string} text
 * @param {readonly Category[]} categories
 * @returns {string | null} id de la categoría.
 */
export function resolveCategory(text, categories) {
  const parts = text.split(">").map(comparable).filter((part) => part !== "");
  if (parts.length === 0) {
    return null;
  }
  const leafName = parts[parts.length - 1];
  const parentName = parts.length > 1 ? parts[0] : null;
  const matches = categories.filter((category) => comparable(category.name) === leafName || category.id === leafName.replace(/ /g, "-"));
  if (parentName !== null) {
    const parent = categories.find((category) => category.parent === undefined && comparable(category.name) === parentName);
    const child = matches.find((category) => category.parent === parent?.id);
    if (child !== undefined) {
      return child.id;
    }
  }
  // Con varios del mismo nombre se prefiere la subcategoría (la más específica).
  const leaf = matches.find((category) => category.parent !== undefined);
  return (leaf ?? matches[0])?.id ?? null;
}

/**
 * @typedef {Object} FieldChange
 * @property {Field} field
 * @property {string} before  Para mostrar.
 * @property {string} after
 */

/**
 * @typedef {Object} PlannedUpdate
 * @property {string} id
 * @property {string} name
 * @property {number} row        Número de fila en la hoja (desde 1).
 * @property {Partial<Product>} patch
 * @property {boolean} clearOffer  Quitar la oferta (precio anterior vacío en la hoja).
 * @property {boolean} clearSaleEnd Quitar la fecha de fin (columna «Oferta hasta» vacía).
 * @property {FieldChange[]} changes
 */

/**
 * @typedef {Object} PlannedCreation
 * @property {number} row
 * @property {string} name
 * @property {Partial<Product>} fields
 * @property {boolean} categoryGuessed  true si no se reconoció la categoría y se usó la de respaldo.
 */

/**
 * @typedef {Object} SkippedRow
 * @property {number} row
 * @property {string} reason
 */

/**
 * @typedef {Object} ImportPlan
 * @property {PlannedUpdate[]} updates
 * @property {PlannedCreation[]} creations
 * @property {SkippedRow[]} skipped
 * @property {number} unchanged  Filas que coinciden con un producto pero no cambian nada.
 */

/**
 * @typedef {Object} ImportOptions
 * @property {boolean} createNew          Crear productos para las filas que no existan.
 * @property {string} fallbackCategory    Categoría para filas nuevas sin categoría reconocida.
 */

/**
 * @param {number} cents
 * @returns {string}
 */
function money(cents) {
  return `S/ ${(cents / 100).toFixed(2)}`;
}

/**
 * Arma el plan sin tocar nada.
 * @param {readonly (readonly string[])[]} dataRows  Filas de datos (sin el encabezado).
 * @param {number} firstRowNumber  Número en la hoja de la primera fila de datos.
 * @param {ColumnMapping} mapping
 * @param {readonly Product[]} products
 * @param {readonly Category[]} categories
 * @param {ImportOptions} options
 * @returns {ImportPlan}
 */
export function planImport(dataRows, firstRowNumber, mapping, products, categories, options) {
  const byCode = new Map(products.map((product) => [product.id.toLowerCase(), product]));
  const byName = new Map(products.map((product) => [comparable(product.name), product]));

  /** @type {ImportPlan} */
  const plan = { updates: [], creations: [], skipped: [], unchanged: 0 };
  /** Evita que dos filas actualicen o creen lo mismo. */
  /** @type {Set<string>} */
  const seen = new Set();

  /**
   * @param {readonly string[]} row
   * @param {Field} field
   * @returns {string}
   */
  const cell = (row, field) => (mapping[field] === -1 ? "" : (row[mapping[field]] ?? "").trim());

  dataRows.forEach((row, index) => {
    const rowNumber = firstRowNumber + index;
    if (row.every((value) => value.trim() === "")) {
      return;
    }
    const name = cell(row, "name");
    const code = cell(row, "code").toLowerCase();
    const existing = (code !== "" ? byCode.get(code) : undefined) ?? (name !== "" ? byName.get(comparable(name)) : undefined);

    const priceText = cell(row, "price");
    const price = priceText === "" ? null : parsePrice(priceText);
    if (priceText !== "" && (price === null || price === 0)) {
      plan.skipped.push({ row: rowNumber, reason: `Precio no válido («${priceText}»).` });
      return;
    }
    const compareText = cell(row, "compareAt");
    const compareAt = compareText === "" ? null : parsePrice(compareText);
    const stockText = cell(row, "stock");
    const stock = stockText === "" ? null : parseStock(stockText);
    const endsText = cell(row, "saleEndsAt");
    const saleEndsAt = endsText === "" ? null : parseDate(endsText);
    if (endsText !== "" && saleEndsAt === null) {
      plan.skipped.push({ row: rowNumber, reason: `Fecha de fin de oferta no válida («${endsText}»). Usa día/mes/año.` });
      return;
    }
    const categoryText = cell(row, "category");
    const categoryId = categoryText === "" ? null : resolveCategory(categoryText, categories);
    const brand = cell(row, "brand");
    const description = cell(row, "description");

    if (existing !== undefined) {
      if (seen.has(existing.id)) {
        plan.skipped.push({ row: rowNumber, reason: `«${existing.name}» ya apareció en una fila anterior.` });
        return;
      }
      seen.add(existing.id);

      /** @type {Partial<Product>} */
      const patch = {};
      /** @type {FieldChange[]} */
      const changes = [];
      const nextPrice = price ?? existing.price;
      if (price !== null && price !== existing.price) {
        patch.price = price;
        changes.push({ field: "price", before: money(existing.price), after: money(price) });
      }
      // Oferta: un precio anterior mayor la crea o la cambia; la columna vacía la quita.
      let clearOffer = false;
      let clearSaleEnd = false;
      if (mapping.compareAt !== -1) {
        if (compareAt !== null && compareAt > nextPrice) {
          if (compareAt !== existing.compareAt) {
            patch.compareAt = compareAt;
            changes.push({ field: "compareAt", before: existing.compareAt === undefined ? "—" : money(existing.compareAt), after: money(compareAt) });
          }
          if (saleEndsAt !== null && saleEndsAt !== existing.saleEndsAt) {
            patch.saleEndsAt = saleEndsAt;
            changes.push({ field: "saleEndsAt", before: existing.saleEndsAt ?? "—", after: saleEndsAt });
          } else if (saleEndsAt === null && mapping.saleEndsAt !== -1 && existing.saleEndsAt !== undefined) {
            clearSaleEnd = true;
            changes.push({ field: "saleEndsAt", before: existing.saleEndsAt, after: "sin fecha de fin" });
          }
        } else if (existing.compareAt !== undefined) {
          clearOffer = true;
          changes.push({ field: "compareAt", before: money(existing.compareAt), after: "sin oferta" });
        }
      } else if (existing.compareAt !== undefined && existing.compareAt <= nextPrice) {
        // El precio nuevo alcanzó al anterior: la oferta ya no tiene sentido.
        clearOffer = true;
        changes.push({ field: "compareAt", before: money(existing.compareAt), after: "sin oferta" });
      }
      if (stock !== null && stock !== existing.stock) {
        patch.stock = stock;
        changes.push({ field: "stock", before: String(existing.stock), after: String(stock) });
      }
      if (categoryId !== null && categoryId !== existing.category) {
        patch.category = categoryId;
        changes.push({ field: "category", before: existing.category, after: categoryId });
      }
      if (brand !== "" && brand !== existing.brand) {
        patch.brand = brand;
        changes.push({ field: "brand", before: existing.brand, after: brand });
      }
      if (description !== "" && description !== existing.description) {
        patch.description = description;
        changes.push({ field: "description", before: "…", after: "texto nuevo" });
      }
      if (code !== "" && name !== "" && comparable(name) !== comparable(existing.name)) {
        // Emparejado por código con otro nombre: se renombra.
        patch.name = name;
        changes.push({ field: "name", before: existing.name, after: name });
      }

      if (changes.length === 0) {
        plan.unchanged += 1;
      } else {
        plan.updates.push({ id: existing.id, name: existing.name, row: rowNumber, patch, clearOffer, clearSaleEnd, changes });
      }
      return;
    }

    if (!options.createNew) {
      plan.skipped.push({ row: rowNumber, reason: `«${name || code}» no existe en el catálogo (crear productos nuevos está desactivado).` });
      return;
    }
    if (name === "") {
      plan.skipped.push({ row: rowNumber, reason: "Falta el nombre." });
      return;
    }
    if (price === null) {
      plan.skipped.push({ row: rowNumber, reason: `«${name}» no tiene precio.` });
      return;
    }
    const key = `new:${comparable(name)}`;
    if (seen.has(key)) {
      plan.skipped.push({ row: rowNumber, reason: `«${name}» está repetido en la hoja.` });
      return;
    }
    seen.add(key);

    /** @type {Partial<Product>} */
    const fields = { name, price, stock: stock ?? 0, category: categoryId ?? options.fallbackCategory };
    if (compareAt !== null && compareAt > price) {
      fields.compareAt = compareAt;
      if (saleEndsAt !== null) {
        fields.saleEndsAt = saleEndsAt;
      }
    }
    if (brand !== "") {
      fields.brand = brand;
    }
    if (description !== "") {
      fields.description = description;
    }
    plan.creations.push({ row: rowNumber, name, fields, categoryGuessed: categoryId === null });
  });

  return plan;
}

/**
 * Aplica el plan y devuelve la lista nueva de productos (los nuevos, al principio).
 * @param {readonly Product[]} products
 * @param {ImportPlan} plan
 * @returns {Product[]}
 */
export function applyImport(products, plan) {
  const updates = new Map(plan.updates.map((update) => [update.id, update]));
  const updated = products.map((product) => {
    const update = updates.get(product.id);
    if (update === undefined) {
      return product;
    }
    const next = { ...product, ...update.patch };
    if (update.clearOffer) {
      delete next.compareAt;
      delete next.saleEndsAt;
    }
    if (update.clearSaleEnd) {
      delete next.saleEndsAt;
    }
    return next;
  });

  const ids = updated.map((product) => product.id);
  const slugs = new Set(updated.map((product) => product.slug));
  /** @type {Product[]} */
  const created = [];
  for (const creation of plan.creations) {
    const id = nextProductId(ids);
    ids.push(id);
    const slug = uniqueSlug(slugify(creation.name) || id, slugs);
    slugs.add(slug);
    created.push({ ...blankProduct(id, String(creation.fields.category)), ...creation.fields, id, slug });
  }
  return [...created, ...updated];
}
