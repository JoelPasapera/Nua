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
 * @property {number} lineTotal       Céntimos.
 */

/**
 * @typedef {"lima" | "callao" | "provincias"} ShippingZone
 */

/**
 * Estado de un cupón aplicado.
 * @typedef {Object} CouponStatus
 * @property {string} code
 * @property {boolean} valid
 * @property {string} message
 */

/**
 * Resumen económico del carrito.
 * @typedef {Object} CartSummary
 * @property {number} itemCount
 * @property {number} subtotal
 * @property {number} discount
 * @property {number} shipping
 * @property {number} total
 * @property {number} freeShippingRemaining  Céntimos que faltan para envío gratis (0 si ya aplica).
 * @property {CouponStatus | null} coupon
 */

/**
 * @typedef {"yape" | "transferencia" | "contraentrega"} PaymentMethod
 */

/**
 * Datos del formulario de pedido.
 * @typedef {Object} CheckoutData
 * @property {string} fullName
 * @property {string} email
 * @property {string} phone
 * @property {ShippingZone} zone
 * @property {string} district
 * @property {string} address
 * @property {string} reference
 * @property {PaymentMethod} payment
 * @property {string} notes
 * @property {boolean} acceptTerms
 */

/**
 * Pedido confirmado (se guarda en el historial local).
 * @typedef {Object} Order
 * @property {string} id
 * @property {string} createdAt   Fecha ISO completa.
 * @property {CartLine[]} lines
 * @property {CartSummary} summary
 * @property {CheckoutData} customer
 */

/**
 * Ruta de la aplicación (enrutado por hash).
 * @typedef {{ name: "catalog", params: URLSearchParams } | { name: "product", slug: string, params: URLSearchParams }} Route
 */

/**
 * @typedef {"grid" | "list"} CatalogView
 * @typedef {"light" | "dark"} Theme
 */

/**
 * Estado global de la aplicación (inmutable: cada cambio crea un objeto nuevo).
 * @typedef {Object} AppState
 * @property {CatalogQuery} query
 * @property {CartLine[]} cart
 * @property {string | null} coupon
 * @property {string[]} favorites  ids de producto.
 * @property {string[]} recent     ids de producto, el más reciente primero.
 * @property {CatalogView} view
 * @property {Theme} theme
 * @property {Route} route
 */

export {};
