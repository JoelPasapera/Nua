// @ts-check

/**
 * @file Tipos compartidos del dominio y de la aplicación.
 * Responsabilidad única: declarar las definiciones de tipo (JSDoc) que usan los demás módulos.
 * No contiene lógica; se importa solo por sus tipos: `import("./types.js").Product`.
 */

/**
 * Variante de un producto: una talla, un color o cualquier otra opción.
 * @typedef {Object} ProductVariant
 * @property {string} id        Identificador único dentro del producto.
 * @property {string} label     Nombre visible ("M", "Azul noche").
 * @property {string} [color]      Si existe (#rrggbb), se muestra como muestra de color.
 * @property {string} [image]      Foto principal de esta variante (por ejemplo, el frasco de ese aroma).
 * @property {string} [thumbnail]  Miniatura de esa foto.
 * @property {number} [price]      Precio propio en céntimos (otra presentación, por ejemplo). Sin él, vale el del producto.
 * @property {boolean} [soldOut]   true: esta variante está agotada y no se puede pedir, aunque el producto tenga stock.
 */

/**
 * Escalón del precio por mayor: desde cuántas unidades baja el precio y a cuánto.
 * @typedef {Object} PriceTier
 * @property {number} minQty  Unidades a partir de las que vale (2 o más).
 * @property {number} price   Precio de cada unidad, en céntimos.
 */

/**
 * Producto del catálogo. Los importes van en céntimos (enteros) para evitar
 * errores de coma flotante al sumar.
 * @typedef {Object} Product
 * @property {string} id
 * @property {string} slug            Fragmento de URL legible.
 * @property {string} name
 * @property {string} brand
 * @property {string} category        id de la categoría más específica (hoja del árbol).
 * @property {number} price           Precio actual en céntimos.
 * @property {number} [compareAt]     Precio anterior en céntimos, si está rebajado.
 * @property {string} [saleEndsAt]    Último día de la oferta ("AAAA-MM-DD", hora de Lima). Sin él, dura hasta quitarla.
 * @property {PriceTier[]} [wholesale] Precio por mayor, de menos a más unidades (ausente si no tiene). Ver js/domain/line-price.js.
 * @property {number} rating          Valoración media de 0 a 5.
 * @property {number} reviews         Número de reseñas.
 * @property {number} stock           Unidades disponibles.
 * @property {string} createdAt       Fecha ISO (AAAA-MM-DD) de alta en el catálogo.
 * @property {string[]} tags
 * @property {string} description
 * @property {Array<[string, string]>} specs  Pares [característica, valor].
 * @property {string} thumbnail               Ruta de la miniatura (relativa a index.html).
 * @property {string} [hoverThumbnail]        Miniatura de la segunda foto, mostrada al pasar el cursor.
 * @property {string[]} images                Rutas de la galería; al menos una.
 * @property {string} variantName             Qué es la variante ("Talla", "Color", "Opción").
 * @property {ProductVariant[]} variants      Al menos una (si el producto no tiene opciones, una "única").
 * @property {boolean} [featured]  true: destacado; sale entre los primeros de la portada y de su categoría.
 * @property {boolean} [hidden]    true: oculto. La tienda y el servidor no lo leen (ver `includeHidden` en
 *   js/data/catalog-loader.js); solo el panel lo conserva, para prepararlo o retirarlo sin borrarlo.
 */

/**
 * Categoría del árbol. Las que no tienen `parent` son departamentos.
 * @typedef {Object} Category
 * @property {string} id
 * @property {string} name
 * @property {string} [parent]  id del departamento al que pertenece.
 */

/**
 * Claves de ordenación del catálogo.
 * @typedef {"relevance" | "price-asc" | "price-desc" | "rating" | "newest" | "name"} SortKey
 */

/**
 * Consulta activa sobre el catálogo. Es la única fuente de verdad de filtros,
 * orden y página; la URL y el formulario se sincronizan con ella.
 * @typedef {Object} CatalogQuery
 * @property {string} text            Texto de búsqueda libre.
 * @property {string} category        id de departamento o de subcategoría, o "" para todas.
 * @property {string[]} brands        Marcas seleccionadas (vacío = todas).
 * @property {number | null} priceMin Céntimos, o null sin límite.
 * @property {number | null} priceMax Céntimos, o null sin límite.
 * @property {number} minRating       0 = sin filtro.
 * @property {boolean} inStock
 * @property {boolean} onSale
 * @property {boolean} favoritesOnly
 * @property {SortKey} sort
 * @property {number} page            Empieza en 1.
 */

/**
 * Resultado de ejecutar una consulta.
 * @typedef {Object} CatalogResult
 * @property {Product[]} items        Productos de la página actual.
 * @property {number} total           Total de coincidencias (todas las páginas).
 * @property {number} page            Página efectiva (ajustada al rango).
 * @property {number} pageCount
 * @property {Map<string, number>} categoryCounts  Conteo por categoría (departamentos incluidos) ignorando el filtro de categoría.
 * @property {Map<string, number>} brandCounts     Conteo por marca ignorando el filtro de marca.
 */

/**
 * Línea del carrito tal como se guarda (solo referencias).
 * @typedef {Object} CartLine
 * @property {string} productId
 * @property {string} variantId
 * @property {number} qty
 */

/**
 * Línea del carrito unida con su producto y variante, lista para mostrar.
 * @typedef {Object} ResolvedCartLine
 * @property {string} key
 * @property {Product} product
 * @property {ProductVariant} variant
 * @property {number} qty
 * @property {number} unitPrice       Céntimos por unidad, ya con el precio propio de la variante o el precio por mayor.
 * @property {number} lineTotal       Céntimos.
 */

/**
 * Resumen de «Mi lista».
 * @typedef {Object} ListSummary
 * @property {number} itemCount  Unidades en total.
 * @property {number} total      Céntimos.
 */

/**
 * Ruta de la aplicación (enrutado por hash).
 *   - "catalog": el catálogo, con sus filtros en `params`.
 *   - "product": la ficha de un producto.
 *   - "list": un enlace de lista compartida; `code` es la lista tal como viene
 *     escrita en la dirección (la lee js/domain/list-link.js). Detrás se ve el catálogo.
 * @typedef {{ name: "catalog", params: URLSearchParams }
 *   | { name: "product", slug: string, params: URLSearchParams }
 *   | { name: "list", code: string, params: URLSearchParams }} Route
 */

/**
 * @typedef {"grid" | "list"} CatalogView
 * @typedef {"light" | "dark"} Theme
 */

/**
 * Estado global de la aplicación (inmutable: cada cambio crea un objeto nuevo).
 * @typedef {Object} AppState
 * @property {CatalogQuery} query
 * @property {CartLine[]} cart       «Mi lista»: lo que el cliente quiere pedir.
 * @property {string[]} favorites  ids de producto.
 * @property {string[]} recent     ids de producto, el más reciente primero.
 * @property {readonly import("./domain/past-orders.js").PastOrder[]} pastOrders
 *   Pedidos ya enviados desde este navegador, el más reciente primero (para «Repetir mi último pedido»).
 * @property {CatalogView} view
 * @property {Theme} theme
 * @property {Route} route
 */

export {};
