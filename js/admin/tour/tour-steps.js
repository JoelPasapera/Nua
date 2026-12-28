// @ts-check

/**
 * @file Pasos del tutorial del panel.
 * Responsabilidad única: el contenido del recorrido (qué se señala y qué se explica).
 * No sabe nada del DOM: la interfaz (ui/tour.js) busca cada `target` y salta los
 * pasos cuyo elemento no existe en ese momento (p. ej. sin productos no hay editor).
 */

/**
 * @typedef {Object} TourStep
 * @property {string | null} target  Selector CSS del elemento a señalar; null = tarjeta centrada.
 * @property {string} title
 * @property {string} body
 */

/** @type {readonly TourStep[]} */
export const TOUR_STEPS = Object.freeze([
  {
    target: null,
    title: "Bienvenido al panel de Núa",
    body: "Aquí cambias todo lo que se ve en la tienda: productos, fotos, precios, categorías y datos de contacto. Este recorrido dura un minuto. Puedes usar las flechas del teclado y salir con Esc.",
  },
  {
    target: "[data-product-list]",
    title: "Tus productos",
    body: "Esta es la lista de todo el catálogo. Pulsa un producto para abrirlo a la derecha y editarlo.",
  },
  {
    target: "[data-list-search]",
    title: "Buscar en la lista",
    body: "Escribe parte del nombre, la marca o la categoría para encontrar un producto rápido.",
  },
  {
    target: "[data-select-toggle]",
    title: "Seleccionar varios",
    body: "Marca varios productos de la lista para moverlos de categoría, agotarlos o eliminarlos de una vez. «Los de ejemplo» marca de un toque los productos de muestra con los que viene la tienda.",
  },
  {
    target: "[data-review-open]",
    title: "Cosas por revisar",
    body: "El panel repasa el catálogo y te avisa de lo que conviene arreglar: productos de ejemplo, datos de la tienda sin llenar, nombres que no dicen qué es el producto o fichas sin descripción. Nada de eso impide publicar.",
  },
  {
    target: "[data-add-product]",
    title: "Nuevo producto",
    body: "Crea un producto vacío y lo abre en el editor. Llena al menos la foto, el nombre, la categoría y el precio.",
  },
  {
    target: '[data-tour="fotos"]',
    title: "Fotos",
    body: "Arrastra aquí tus fotos o pulsa para elegirlas. La primera es la principal. El panel las recorta y comprime solo, así que puedes subirlas tal como salen del celular.",
  },
  {
    target: '[data-tour="datos"]',
    title: "Datos del producto",
    body: "Nombre, categoría, marca y descripción: es lo que ve el cliente en la tarjeta y en la ficha del producto.",
  },
  {
    target: '[data-tour="precio"]',
    title: "Precio, oferta y stock",
    body: "Para poner algo en oferta, escribe el precio anterior: la tienda mostrará el descuento. Si pones una fecha de fin, la oferta se quita sola ese día. Con 0 unidades aparece como agotado. Si vendes por cantidad, añade un precio por mayor: desde tantas unidades, cada una cuesta menos.",
  },
  {
    target: '[data-tour="variantes"]',
    title: "Variantes",
    body: "Si un producto viene en varios tipos, aromas o presentaciones, añádelos aquí: cada uno con su nombre y su foto, que subes pulsando su cuadro. Si uno cuesta distinto, ponle su precio propio; si se te acabó, márcalo como agotado. En la tienda, el cliente ve todos y marca cuántas unidades quiere de cada uno.",
  },
  {
    target: '[data-tour="visibilidad"]',
    title: "Destacar u ocultar",
    body: "Marca «Destacar» en los productos con los que quieres abrir la tienda: salen primero en la portada y en su categoría. Y si uno todavía no está listo, o se te acabó por un tiempo, ocúltalo: sigue aquí, en tu catálogo, pero la tienda no lo muestra ni deja pedirlo.",
  },
  {
    target: "[data-orders]",
    title: "Pedidos",
    body: "Cada pedido que llega por WhatsApp, Yape o Mercado Pago queda registrado con su código (NUA-…). Los pagos en línea se confirman solos, solo si el monto coincide; los de Yape los marcas tú tras verlos en tu app. Aquí también los marcas entregados o cancelados, y descargas una copia de todos en Excel. El número rojo indica cuántos esperan algo de ti.",
  },
  {
    target: "[data-stats]",
    title: "Estadísticas",
    body: "Cuántas visitas tiene la tienda, qué productos se miran y se añaden más, cuántas visitas terminan en pedido y qué busca la gente sin encontrarlo (buena pista de qué ofrecer). Son contadores anónimos: no se guarda quién visita.",
  },
  {
    target: "[data-bulk-prices]",
    title: "Precios en bloque",
    body: "Sube o baja precios de muchos productos a la vez (por porcentaje o en soles), o pon una categoría entera en oferta. Ves cada cambio antes de aplicarlo.",
  },
  {
    target: "[data-import-excel]",
    title: "Excel",
    body: "Descarga el catálogo en Excel para editarlo en tu computadora, o importa la lista de un proveedor. Antes de aplicar te muestra qué productos se crean y cuáles cambian.",
  },
  {
    target: "[data-photo-batch]",
    title: "Fotos en lote",
    body: "Sube de una vez las fotos de muchos productos. Cada foto va al producto que nombre su archivo (su código, como p039.jpg, o su nombre) y puedes corregir el reparto antes de subirlas.",
  },
  {
    target: "[data-catalog-export]",
    title: "Catálogo PDF",
    body: "Genera un catálogo en PDF o imágenes listas para mandar por WhatsApp. Cada producto lleva su enlace a la tienda, y los que tienen tipos salen con cada tipo y su foto al lado.",
  },
  {
    target: "[data-categories]",
    title: "Categorías",
    body: "Cambia los nombres de las categorías, crea nuevas, ordénalas o elimínalas. Si eliminas una que tiene productos, eliges a qué categoría pasarlos.",
  },
  {
    target: "[data-store-settings]",
    title: "Datos de la tienda",
    body: "El número donde llegan los pedidos, los datos de Yape, el cobro con tarjeta, cómo comprar y a dónde entregas, el texto de la portada (el titular y la presentación de tu tienda), el stock que se descuenta solo con cada pedido y los datos del negocio (razón social, RUC y dirección) que aparecen en el Libro de Reclamaciones y en la política de privacidad. También el código de Google y tu dominio propio, si lo tienes.",
  },
  {
    target: "[data-complaints]",
    title: "Reclamos",
    body: "Las hojas del Libro de Reclamaciones que llegan desde la tienda. La ley da 15 días hábiles para responder: aquí ves cuántos quedan, escribes la respuesta y se envía al cliente por correo. También descargas una copia del Libro en Excel, para conservarla. El número rojo indica cuántas faltan responder.",
  },
  {
    target: "[data-save-status]",
    title: "Estado de los cambios",
    body: "Te avisa si tienes cambios sin publicar. Los cambios se guardan en este navegador mientras trabajas, pero la tienda no los ve hasta que publicas.",
  },
  {
    target: "[data-publish]",
    title: "Publicar en la tienda",
    body: "Sube tus cambios a la tienda (también con Ctrl + S). La primera vez te pide conectar GitHub con tu token. En 1 o 2 minutos la tienda se actualiza sola. Debajo verás cuántas publicaciones llevas este mes: conviene juntar varios cambios en cada una.",
  },
  {
    target: ".admin-more > summary",
    title: "Otras formas de guardar",
    body: "Una copia de seguridad: guarda el proyecto en una carpeta de tu computadora o descárgalo como ZIP.",
  },
  {
    target: "[data-tour-start]",
    title: "Listo",
    body: "Eso es todo. Si quieres ver este recorrido otra vez, pulsa «Tutorial» cuando quieras.",
  },
]);
