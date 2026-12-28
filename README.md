<p align="center">
  <a href="https://nua-oficial.pages.dev/">
    <img src="assets/img/compartir-tienda.jpg" alt="Núa: tienda virtual de aseo personal. Tu aseo de cada día, hecho con cuidado." width="820">
  </a>
</p>

<h1 align="center">Núa · tienda virtual de aseo personal</h1>

<p align="center">
  Catálogo en línea con pedidos por WhatsApp, pago con Yape y Mercado Pago, y un panel de
  administración que publica directo en GitHub.<br>
  <strong>HTML, CSS y JavaScript nativos: sin frameworks y sin dependencias.</strong>
</p>

<p align="center">
  <a href="https://nua-oficial.pages.dev/"><img src="https://img.shields.io/badge/Ver_la_tienda_en_vivo-nua--oficial.pages.dev-2f6f1f?style=for-the-badge&logo=cloudflarepages&logoColor=white" alt="Ver la tienda en vivo"></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/JavaScript-ES2022-f7df1e?logo=javascript&logoColor=black" alt="JavaScript ES2022">
  <img src="https://img.shields.io/badge/HTML5-sem%C3%A1ntico-e34f26?logo=html5&logoColor=white" alt="HTML5 semántico">
  <img src="https://img.shields.io/badge/CSS-capas_y_oklch-1572b6?logo=css&logoColor=white" alt="CSS con capas y oklch">
  <img src="https://img.shields.io/badge/frameworks-0-2f6f1f" alt="0 frameworks">
  <img src="https://img.shields.io/badge/dependencias-0-2f6f1f" alt="0 dependencias">
  <img src="https://img.shields.io/badge/pruebas-374_pasan-2f6f1f?logo=nodedotjs&logoColor=white" alt="374 pruebas">
  <img src="https://img.shields.io/badge/tipos-JSDoc_%2B_tsc_estricto-3178c6?logo=typescript&logoColor=white" alt="Tipos con JSDoc y tsc estricto">
  <img src="https://img.shields.io/badge/PWA-sin_conexi%C3%B3n-5a0fc8?logo=pwa&logoColor=white" alt="PWA sin conexión">
  <img src="https://img.shields.io/badge/Cloudflare-Pages_%2B_Functions-f38020?logo=cloudflare&logoColor=white" alt="Cloudflare Pages y Functions">
</p>

---

## Qué es

Núa es la tienda en línea de una marca peruana de aseo personal. Resuelve un problema muy común en
los negocios pequeños de Perú: **vender por WhatsApp sin depender de un PDF desactualizado** y sin
pagar una plataforma de comercio electrónico.

- **El cliente** busca, filtra y arma su lista con aromas y cantidades. Luego envía el pedido por
  WhatsApp con un botón, o lo paga antes con Yape o en línea con tarjeta.
- **El dueño** maneja todo desde un panel: productos, fotos, precios, ofertas con fecha de fin,
  importación desde Excel y catálogo en PDF. Publica con un clic, **sin escribir código y sin
  servidor propio**. El panel guarda los cambios como commits en el repositorio, y Cloudflare
  vuelve a desplegar la tienda.

<table>
  <tr>
    <td width="50%"><img src="docs/capturas/01-portada.webp" alt="Portada de la tienda con el escaparate por categorías"></td>
    <td width="50%"><img src="docs/capturas/07-catalogo.webp" alt="Catálogo con filtros por categoría, marca y precio"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Portada</b> · escaparate por categoría</sub></td>
    <td align="center"><sub><b>Catálogo</b> · filtros combinables y orden</sub></td>
  </tr>
</table>

## Capturas

### La tienda

<table>
  <tr>
    <td width="50%"><img src="docs/capturas/03-ficha.webp" alt="Ficha de producto: precio por mayor con el escalón alcanzado, una fila por aroma con su cantidad y el botón que suma unidades y total"></td>
    <td width="50%"><img src="docs/capturas/04-lista.webp" alt="Cajón Mi lista con cantidades, el precio por mayor aplicado, el total y los botones de WhatsApp y Yape siempre a la vista"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Ficha de producto</b> · una fila por aroma y precio por mayor</sub></td>
    <td align="center"><sub><b>Mi lista</b> · pedido por WhatsApp o pago con Yape</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/capturas/05-yape.webp" alt="Diálogo de pago con Yape con monto exacto y celular para copiar"></td>
    <td width="50%"><img src="docs/capturas/02-oscuro.webp" alt="La tienda en tema oscuro"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Pago con Yape</b> · monto exacto y datos para copiar</sub></td>
    <td align="center"><sub><b>Tema oscuro</b> · tokens de color por rol</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/capturas/06-movil.webp" alt="La tienda en el celular: portada, ficha de producto y Mi lista" width="860"><br>
  <sub><b>En el celular</b> · diseño adaptable de 320 px en adelante</sub>
</p>

### El panel de administración

<table>
  <tr>
    <td colspan="2"><img src="docs/capturas/08-panel.webp" alt="Panel de productos con las herramientas, la lista, el editor, el botón Publicar en la tienda y el contador de publicaciones del mes"></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><sub><b>Panel</b> · editar productos, fotos y variantes, y publicar en GitHub con un clic</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/capturas/14-seleccion.webp" alt="Selección múltiple en la lista del panel: cuatro productos marcados y los botones Mover, Agotar y Eliminar"></td>
    <td width="50%"><img src="docs/capturas/15-fotos-en-lote.webp" alt="Diálogo Fotos en lote: cada foto con el producto al que va y el motivo del emparejamiento"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Seleccionar varios</b> · mover, agotar o eliminar de una vez, con «Deshacer»</sub></td>
    <td align="center"><sub><b>Fotos en lote</b> · cada foto va al producto que nombra su archivo</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/capturas/13-estadisticas.webp" alt="Estadísticas del panel: cifras de visitas, gráfico de visitas por día con el globo de una columna, camino hasta el pedido y por dónde entran las visitas"></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><sub><b>Estadísticas</b> · contadores anónimos propios, sin cookies; gráficos en SVG hechos a mano</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/capturas/09-bloque.webp" alt="Diálogo de precios en bloque con vista previa de cambios"></td>
    <td width="50%"><img src="docs/capturas/10-excel.webp" alt="Importación de Excel con columnas reconocidas automáticamente"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Precios en bloque</b> · ofertas con fecha de fin y vista previa</sub></td>
    <td align="center"><sub><b>Importar Excel</b> · reconoce las columnas de un proveedor</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/capturas/11-catalogo-pdf.webp" alt="Página del catálogo en PDF generado por el panel"></td>
    <td width="50%"><img src="docs/capturas/12-compartir.webp" alt="Tarjeta para compartir un producto en WhatsApp con foto, precio y oferta"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Catálogo en PDF</b> · cada producto es un enlace a la tienda</sub></td>
    <td align="center"><sub><b>Vista previa en WhatsApp</b> · generada al publicar</sub></td>
  </tr>
</table>

## Características

**Para el cliente**

- Búsqueda instantánea con sugerencias, tolerancia a errores de tipeo al final de la palabra y campos ponderados.
- Filtros combinables: árbol de categorías, marca, **rango de precio con histograma**, valoración (solo si el catálogo tiene reseñas), stock y ofertas. Todo queda en la URL, así que un enlace abre la tienda ya filtrada.
- Ficha con galería, ficha técnica y productos relacionados. Las **variantes** (tipos, aromas, presentaciones…) se piden en **una fila por variante**, con su foto, su nombre y su cantidad: quien quiere 3 de un tipo y 6 de otro recorre la lista una vez y lo añade todo con un solo botón, fijo al pie, que dice cuántas unidades son y cuánto suman. Cada variante puede tener **precio propio** (otra presentación) o estar **agotada** sin afectar a las demás (se queda en la lista, en gris y con un rótulo **AGOTADO** bien visible); con precios distintos, la tarjeta anuncia «Desde S/ …» y en ella el botón dice «Elegir». Al tocar la foto se abre **a pantalla completa para ampliarla** (pellizco, rueda, doble toque, botones o teclado) y leer la etiqueta; el botón «atrás» del teléfono cierra el visor y deja la ficha abierta.
- **De una línea a otra de la misma marca sin cerrar la ficha**: si la marca tiene más productos, la ficha lleva arriba unas **pestañas** con ellos («Savital: Shampoo · Acondicionador · Crema de peinar»). Un toque cambia de producto en el sitio, y el nombre de la marca abre el catálogo de solo esa marca. No hay nada que configurar: salen solas cuando dos productos comparten marca.
- **Pensada para el teléfono**: catálogo a **dos columnas**, fotos nítidas en pantallas de alta densidad (miniaturas de 480 px) y una versión de 1600 px que solo se descarga al ampliar. En cada fila de tarjetas, el precio y el botón quedan **sobre el mismo renglón**, tenga o no el producto oferta, «Desde» o precio por mayor.
- **Cualquier foto llena su recuadro**: un recorte con fondo transparente descansa sobre el papel; un afiche o una foto de estudio sobre blanco ocupan el recuadro entero, **sin recortarse**, y si no son cuadrados el hueco se pinta con la prolongación de sus propios bordes. Vale igual en tarjetas, ficha, «Mi lista», buscador, tarjeta de WhatsApp y catálogo en PDF. La tienda lo decide sola mirando el borde de cada foto, y el panel lo deja anotado en el nombre del archivo para que el servidor la pinte así desde el primer momento, sin esperar al JavaScript (ver [DESIGN.md](DESIGN.md)).
- «Mi lista»: cantidades, total y fecha. Desde ahí se envía **por WhatsApp**, se paga **con Yape** al celular de la tienda o **en línea con Mercado Pago** (tarjeta o Yape). Las tres vías comparten **un solo código de pedido**, y el stock se respeta entre todas las variantes de un producto. El total y los botones de pedir quedan **siempre a la vista**, en un pie corto que mide lo mismo en cualquier teléfono; lo demás (datos de entrega, cotización, copiar o vaciar) va al final de los productos.
- **Precio por mayor a la vista**: la tarjeta anuncia el primer escalón («6 o más: S/ 16.00 c/u»), la ficha enseña todos y cuánto falta para el siguiente, y «Mi lista» lo aplica sola, lo marca y avisa cuando faltan pocas unidades para pagar menos. Cuentan las unidades de todo el producto, sumando sus variantes.
- **Una lista se comparte con un enlace** que la abre en otro teléfono (`#/lista/p005.coco.4/p039.2`). Quien lo abre ve qué trae, a precios de hoy, y decide si la usa, la suma a la suya o la deja pasar; nada cambia sin preguntar y se puede deshacer. El enlace lleva solo productos y cantidades, nunca precios.
- **Recompra con un toque**: «Repetir mi último pedido» vuelve a llenar la lista con lo que el cliente pidió la última vez (lo recuerda su propio navegador; nada sale del teléfono), avisando de lo que ya no hay. Y la portada muestra **«Lo más pedido»**, calculado con los pedidos reales pagados o entregados.
- **«Cómo comprar y entregas»**: tres pasos, zona de reparto, horario y formas de pago, escritos por el dueño en el panel. Los mismos datos acompañan a «Mi lista» y a la ficha, donde surge la duda.
- **Ofertas con fecha de fin** que se quitan solas en la tienda, en el cobro y en los enlaces, todo a la vez.
- **La portada dice lo que la tienda vende**: el titular, su frase subrayada a mano y la presentación los escribe el dueño en el panel, y el servidor los entrega ya escritos (también como título y descripción para Google y WhatsApp). Los productos **destacados** abren la portada y su categoría.
- Enlaces de producto que en WhatsApp y Facebook se ven **con foto, nombre y precio**.
- **Preparada para Google**: cada producto (`/p/…`) y cada categoría (`/c/…`) tiene su página generada en el servidor, con título, enlace canónico, datos estructurados (producto, oferta, migas de pan, tienda) y mapa del sitio con imágenes. La página llega **ya pintada** (departamentos, escaparate y primeros productos) con el mismo marcado que luego crea el navegador, así que no «salta» al cargar (CLS 0).
- **Cotización en PDF** desde «Mi lista»: logo y datos de la empresa, cliente, tabla de productos, total en números y en letras, validez (recortada si una oferta vence antes) y condiciones. Se descarga, se abre para imprimir o se comparte desde el celular.
- **Libro de Reclamaciones virtual** (Ley 32495): enlace permanente en el pie, hoja con los campos del reglamento, número correlativo, plazo de 15 días hábiles con los feriados de Perú, copia imprimible y por correo.
- **Política de privacidad** en lenguaje llano (Ley N.° 29733 y su reglamento de 2025): qué datos se usan, para qué, con quién y por cuánto tiempo. Está enlazada donde se piden los datos y toma los datos del negocio y los servicios activos del panel.
- Funciona **sin conexión** (también abre productos y categorías que no se habían visitado) y se instala como app (PWA). Tiene tema claro y oscuro, y se puede usar entero con el teclado.

**Para el dueño (panel `/admin`)**

- Productos, fotos (convertidas a WebP en un Web Worker, en tres tamaños: 480 px para las tarjetas, 800 px para la ficha y 1600 px para ampliar), variantes, stock y categorías. Cada foto se ve en el panel **como la verá el cliente**, y al subirla el panel avisa si quedará borrosa o si no es cuadrada (lo ideal: 1600 × 1600 px o más, para que al ampliarla haya detalle que ver).
- El enlace de un producto publicado no cambia solo; si quedó mal, se rehace con su nombre desde el formulario, con confirmación.
- **Publica en GitHub con un clic**: un solo commit atómico por publicación, que sube solo lo que cambió (en paralelo) y reintenta si otra persona publicó al mismo tiempo, si la red falla un momento o si GitHub pide una pausa por exceso de peticiones (espera lo que GitHub indica y no repite lo ya subido). Las tarjetas para compartir llevan en el nombre una huella de su contenido: solo se redibujan las de productos que cambiaron.
- **Precios en bloque**: subir o bajar, poner en oferta hasta una fecha o quitar ofertas, con redondeo a .90 y opción de deshacer.
- **Precio por mayor** por producto, hasta cuatro escalones («desde 6 unidades, S/ 16 cada una»): el panel dice al momento cómo quedará en la tienda o qué hay que corregir. Y **máximo de unidades por producto** a elección (de fábrica 20; para vender por cantidad, 48, 100…), que el servidor aplica igual al cobrar.
- **Armar el pedido de un cliente**: se llena la lista en la tienda, se copia su enlace y se le envía; también sirve para publicar un conjunto de productos con un solo enlace.
- **Selección múltiple**: marcar varios productos (con Mayús + clic, un tramo entero) para moverlos de categoría, agotarlos, ocultarlos o eliminarlos de una vez, con opción de deshacer. Un atajo marca los productos de ejemplo con los que viene la tienda.
- **Destacar y ocultar**: un producto destacado sale entre los primeros; uno oculto se queda en el catálogo pero no existe para la tienda (ni tarjeta, ni ficha, ni buscador, ni mapa del sitio, ni cobro): sirve para prepararlo o retirarlo un tiempo sin borrarlo.
- **Fotos en lote**: se arrastran las fotos de muchos productos y cada una va al suyo **por el nombre del archivo** (código, enlace, nombre o un nombre parecido si no hay duda). El reparto se revisa y se corrige antes de subir.
- **Revisión antes de publicar**: además de lo que impide publicar, el panel señala lo que conviene arreglar (productos de ejemplo, datos del negocio sin llenar, un producto en una categoría que no parece la suya, nombres que no dicen qué es, enlaces que no corresponden, fichas sin descripción). Pregunta una sola vez: lo ya visto no vuelve a interrumpir.
- **Contador de publicaciones del mes**, frente a las 500 construcciones del plan gratuito de Cloudflare Pages: avisa al acercarse al tope y pregunta al alcanzarlo.
- **Excel**: descarga el catálogo en `.xlsx` e importa listas de proveedores (.xlsx o .csv), con columnas detectadas y vista previa.
- **Catálogo en PDF** con enlaces, o en imágenes para los estados de WhatsApp. Los productos con precio por mayor lo llevan anotado sobre la foto, y un producto con tipos se enseña **con todos sus tipos al lado, cada uno con su foto y su nombre** (los agotados, solo si se pide).
- **Categorías editables**: renombrar, crear, ordenar, mover y eliminar departamentos y subcategorías; al eliminar, sus productos pasan a la categoría que elijas. Los enlaces compartidos no se rompen.
- **Copia de pedidos y reclamos en Excel**: un clic descarga todo lo registrado (también lo que ya no cabe en la lista del panel, que el servidor entrega por páginas) en un libro de varias hojas: pedidos, productos pedidos y, en la del Libro de Reclamaciones, cada hoja con su respuesta. Se arma en el navegador; no se sube a ningún sitio.
- **Pedidos**: todos los pedidos (WhatsApp, Yape y Mercado Pago) con su código, filtros por estado y botones para marcarlos pagados, entregados o cancelados. Los pagos en línea se concilian solos con un *webhook* de Mercado Pago: solo pasan a «pagado» si el código, la moneda y el monto coinciden exactamente; un intento rechazado que avisa tarde no pisa al pago aprobado, y un segundo pago aprobado del mismo pedido se señala como cobro doble.
- **Stock que se descuenta solo** (opcional): al marcar un pedido como pagado o entregado se restan sus unidades del catálogo, y si se cancela, vuelven. Cada pedido se descuenta una sola vez aunque el panel se abra en varios equipos: la cuenta de pedidos ya descontados se publica junto al catálogo, en el mismo commit.
- **Estadísticas propias**, sin Google Analytics ni cookies: visitas por día, productos más vistos y más añadidos, cuántas visitas terminan en pedido, **qué busca la gente sin encontrarlo** y los fallos de JavaScript que le ocurren a algún cliente. Son contadores anónimos en la base de datos de la tienda; no se guarda quién visita. Los gráficos están hechos a mano en SVG, con tabla de datos y uso completo con el teclado.
- **Reclamos**: las hojas del Libro de Reclamaciones con los días hábiles que quedan para responder; la respuesta se guarda en la hoja y se envía al cliente por correo.
- **Tutorial guiado** que se abre la primera vez y señala cada parte del panel (foco sobre el elemento, tarjeta que se coloca sola dentro de la pantalla, navegación con teclado).
- Datos de WhatsApp y Yape, QR, interruptor del cobro en línea y textos de «Cómo comprar y entregas», sin tocar código. También el **código de verificación de Google Search Console** y la **dirección principal** de la tienda cuando hay dominio propio: el enlace canónico, el mapa del sitio y `robots.txt` pasan a usarla.

## Hecho desde cero

En lugar de añadir librerías, cada pieza está escrita a mano y probada:

| Pieza | Qué hace | Dónde |
|---|---|---|
| Índice de búsqueda | Árbol de prefijos con pesos agregados, intersección de términos y tolerancia a errores | `js/lib/trie.js`, `js/domain/search-index.js` |
| Estado observable | Almacén inmutable con selectores y comparación superficial | `js/core/store.js` |
| Enrutador | Rutas por hash sincronizadas con los filtros y el historial | `js/core/router.js`, `js/state/url-sync.js` |
| Cliente de Git | Blobs → árbol → commit → rama vía la API REST de GitHub; calcula el SHA-1 de cada archivo como `git hash-object` para no volver a subir lo que no cambió; reintentos con espera creciente y respeto de los límites de GitHub (`Retry-After`, `X-RateLimit-*`) | `js/admin/github/` |
| Escritor de ZIP | CRC-32 y formato ZIP, para descargas y para generar los `.xlsx` | `js/admin/zip-writer.js` |
| Lector de ZIP | Directorio central y `DecompressionStream` nativo | `js/lib/zip-reader.js` |
| Lector y escritor de Excel | `.xlsx` (OOXML): textos compartidos, celdas, estilos, encabezado fijo y libros de varias hojas, validados con `openpyxl` | `js/admin/import/`, `js/admin/backup/` |
| Escritor de PDF | PDF 1.4 con imágenes JPEG y enlaces tocables, validado con `qpdf` y `pypdf` | `js/admin/catalog-export/pdf-writer.js` |
| Distribución del catálogo | Paginación por departamentos sin títulos huérfanos. Un producto con tipos es una «familia»: una fila con su tarjeta y una celda por tipo, con celdas más grandes cuantos menos tipos; no se parte si cabe en una página y, si no cabe en ninguna, continúa en la siguiente | `js/admin/catalog-export/catalog-layout.js`, `js/admin/catalog-export/catalog-families.js` |
| Líneas de una marca | Qué productos comparten marca, en qué orden se ofrecen (primero los del mismo departamento) y cómo se llama cada uno sin la marca delante («Savital Shampoo» → «Shampoo»), sin nada que configurar | `js/domain/brand-lines.js`, `js/ui/components/brand-lines.js` |
| Tarjetas para compartir | Imágenes Open Graph de 1200×630 dibujadas en canvas con las fuentes de la marca | `js/admin/media/` |
| Páginas para buscadores | La portada, cada categoría y cada producto se generan en el servidor desde `index.html` (mejora progresiva: el cliente recibe la misma tienda). El contenido de cada pieza sale de una sola función que usan el servidor y el navegador, así el HTML inicial y el que dibuja el JavaScript son idénticos | `server/store-page.js`, `server/store-markup.js`, `js/domain/storefront.js`, `functions/` |
| PDF vectorial | Texto con las fuentes estándar Helvetica (métricas AFM oficiales y codificación WinAnsi), líneas, rellenos, JPEG y enlaces; paginación con encabezado repetido y montos en letras | `js/lib/pdf/`, `js/quote/`, `js/domain/number-words.js` |
| Cliente SMTP | Conversación SMTP (EHLO, AUTH LOGIN, DATA) sobre sockets TLS de Cloudflare y mensajes MIME UTF-8, probado contra un servidor falso | `server/mail/` |
| Días hábiles de Perú | Feriados nacionales con Semana Santa calculada (algoritmo de Meeus/Jones/Butcher) para el plazo legal de 15 días hábiles | `js/domain/business-days.js` |
| Regla de precio única | Precio propio de la variante, precio del producto o precio por mayor según las unidades de todo el producto: una sola función que usan la ficha, «Mi lista», la cotización y el servidor al cobrar, para que nunca den cifras distintas | `js/domain/line-price.js`, `js/domain/availability.js` |
| Enlace de lista | «Mi lista» escrita como un tramo de dirección corto (`p005.coco.4/p039.2`) que solo usa caracteres que ninguna app de mensajería corta o toma por formato; se lee con tolerancia (enlace cortado o retocado) y se ofrece ajustado al catálogo de hoy | `js/domain/list-link.js`, `js/ui/shared-list.js` |
| Controlador de Chrome para pruebas | Chrome DevTools Protocol sobre el WebSocket nativo de Node: páginas aisladas, clics reales, esperas y recogida de errores y de violaciones de la política de seguridad, sin Playwright ni Puppeteer | `tests/browser/helpers/` |
| Tutorial guiado | Foco con sombra dentro de un `<dialog>` modal y colocación pura de la tarjeta (debajo, encima o a los lados, siempre dentro de la pantalla) | `js/admin/tour/`, `js/admin/ui/tour.js` |
| Zona visible de un elemento | En lugar de `scrollIntoView`: desplaza solo los contenedores que mueven al elemento (no la página si vive en una barra fija) y recorta lo que tapan la cabecera y el buscador pegados, con geometría pura de rectángulos | `js/lib/rects.js`, `js/lib/viewing-area.js` |
| Árbol de categorías | Operaciones inmutables de dos niveles: renombrar sin cambiar el id, mover, eliminar reasignando productos y validar | `js/admin/categories/category-ops.js` |
| Plan de importación | Detecta columnas por sinónimos, interpreta `S/ 1.234,50` y fechas de Excel, empareja por código o nombre | `js/admin/import/import-plan.js` |
| Visor con zoom | Ampliar alrededor de un punto y arrastrar sin que la foto se salga del visor: matemática pura, separada de los gestos (pellizco, rueda, doble toque, teclado) | `js/lib/pan-zoom.js`, `js/ui/components/photo-zoom.js` |
| Arranque en dos tiempos | La página, que el servidor entrega ya dibujada, se pinta primero; justo después se piden **todos** los módulos de una vez (lista generada) en lugar de por rondas. El catálogo viaja mientras tanto y pasa de mano en mano: una sola petición, con o sin service worker | `js/main.js`, `js/boot/` |
| Lector de `import` | Recorre el código, sigue los `import` (sin los dinámicos) y escribe las listas de `modulepreload`; contrastado con acorn en todos los archivos del proyecto | `tools/module-preload/` |
| Stock automático | Conciliación idempotente entre pedidos y catálogo: descuenta, devuelve y nunca deja stock negativo; la cuenta guarda una huella del código de pedido, no el código | `js/admin/stock/` |
| Estadísticas | Contadores diarios anónimos en D1 con topes contra abusos, envío por lotes con `sendBeacon`, e informe con gráficos SVG propios (columnas, listas con barras, globo, recorrido con teclado) | `js/domain/analytics-events.js`, `server/stats/`, `js/ui/analytics.js`, `js/admin/ui/charts/` |
| Imágenes del catálogo | Renders 3D propios (three.js en Chrome sin interfaz) con etiquetas dibujadas en canvas | `tools/estudio-3d/` |
| Logotipo | Vectorizado por capas de color desde un JPEG de 300 px | `assets/img/logo-*.svg` |

## Arquitectura

```mermaid
flowchart LR
  subgraph Navegador
    C["Cliente<br/>tienda (index.html)"]
    P["Dueño<br/>panel (/admin)"]
  end
  subgraph Cloudflare
    S["Archivos estáticos<br/>HTML · CSS · JS · catálogo JSON"]
    F["Functions<br/>páginas SEO · /api/pago · /api/pedidos · /api/reclamos · /api/eventos"]
    D[("D1<br/>pedidos, reclamos y contadores")]
  end
  G[("Repositorio GitHub<br/>JoelPasapera/Nua")]
  MP["Mercado Pago"]
  W["WhatsApp"]

  C -->|lee| S
  C -->|vista previa, cobro| F
  F -->|precios del catálogo| S
  F -->|crea y verifica pagos| MP
  F -->|guarda pedidos, reclamos y contadores de visitas| D
  MP -->|webhook de pago| F
  F -->|copia por correo| E["Gmail (SMTP)"]
  C -->|pedido escrito| W
  P -->|commit atómico vía API REST| G
  G -->|despliegue automático| S
```

- **Dominio puro y probado** (`js/domain/`): búsqueda, filtros, «Mi lista», ofertas con fecha. Sin DOM.
- **Estado de una sola dirección**: la interfaz llama a una acción, la acción produce un estado nuevo y cada módulo se repinta solo si cambió lo que le interesa.
- **Interfaz modular** (`js/ui/`, `js/admin/ui/`): un archivo por responsabilidad, cada uno con su función `init…`.
- **Servidor mínimo** (`functions/`, `server/`): recalcula los precios desde el catálogo publicado, nunca desde el navegador; crea y verifica los pagos; genera las páginas para buscadores y redes, y atiende el Libro de Reclamaciones.
- **El repositorio hace de base de datos**: el catálogo es un JSON versionado, y cada publicación es un commit que se puede revertir.

<details>
<summary><b>Estructura de carpetas</b></summary>

```
index.html · admin.html · libro-de-reclamaciones.html · privacidad.html · sw.js · manifest.webmanifest · _headers
css/                 capas de cascada, tokens oklch, un archivo por componente
js/
  core/              almacén observable, enrutador, service worker, almacenamiento
  lib/               árbol de prefijos, DOM seguro, texto, formato, ZIP, rectángulos de pantalla
  data/              carga y validación del catálogo y de los datos de la tienda
  domain/            lógica de negocio pura (búsqueda, filtros, lista, ofertas, WhatsApp)
  state/             estado, acciones, selectores, persistencia, URL
  ui/                módulos de interfaz de la tienda
  boot/              arranque en dos tiempos y lista (generada) de módulos de la tienda
  admin/             panel: estado, editor, GitHub, Excel, PDF, cambios en bloque, fotos en lote, revisión del catálogo, tarjetas, stock, estadísticas
  privacy/           página de la política de privacidad
functions/           Cloudflare Pages Functions (/, /c, /p, /api/pago, /api/pedidos, /api/reclamos, /api/eventos, sitemap, robots)
server/              lógica de las funciones (precios, Mercado Pago, pedidos, páginas SEO, reclamos, correo, estadísticas)
data/                catalogo.json, tienda.json y stock-pedidos.json (pedidos ya descontados del stock)
assets/              logotipo, íconos y fotos de producto en WebP
tests/               374 pruebas con node:test y 15 de navegador (tests/browser)
tools/module-preload/  genera las listas de módulos que se piden por adelantado (npm run precarga)
tools/ci/            comprobación automática para GitHub Actions (apagada hasta que se copie a .github/workflows)
tools/estudio-3d/    estudio de renders del catálogo
docs/                guía del panel y capturas
```

</details>

## Calidad

- **374 pruebas** con `node:test` y ninguna dependencia. Cubren el dominio, el panel (ZIP, Excel, PDF, plan de importación y de publicación, reintentos y pausas de GitHub, selección múltiple, revisión del catálogo, reparto de fotos por nombre de archivo y contador de publicaciones), el servidor de pagos con Mercado Pago simulado (y que, producto por producto del catálogo publicado, cobraría lo mismo que enseña la tienda), las páginas para buscadores (y que el HTML del servidor sea el mismo que dibuja el navegador), los pedidos y la conciliación de pagos (con un *webhook* simulado), el stock automático, la recompra, las estadísticas (contadores con SQLite en lugar de D1, topes, informe, ejes de los gráficos), el visor con zoom, el arranque en dos tiempos y que las listas de módulos estén al día, el tratamiento de las fotos (recorte o a sangre) y los consejos del panel al subirlas, el Libro de Reclamaciones (con un servidor SMTP falso), lo que el servidor deja de guardar pasado su plazo, el dominio propio en las páginas para buscadores, el service worker, los días hábiles de Perú, la geometría con la que el tutorial coloca su foco, la regla de precio (precio propio por variante, variantes agotadas, precio por mayor y ofertas: la tienda y el servidor deben dar la misma cifra), lo que decide el dueño sobre la portada (texto, productos destacados y productos ocultos, que no deben existir para la tienda ni para el servidor), el máximo de unidades por producto (el mismo en la tienda y en el servidor) el enlace de una lista armada (cómo se escribe, cómo se lee si llega cortado o retocado y qué se ofrece de él con el catálogo de hoy), la copia de pedidos y reclamos (lo que escribe cada hoja, la lectura por páginas con la que el panel los trae todos y que un texto de cliente con forma de fórmula o con caracteres que un libro de Excel no admite no la estropea), los archivos de versiones anteriores que el panel retira al publicar, las pestañas de marca de la ficha (qué productos comparten marca, en qué orden y con qué rótulo) y la distribución del catálogo en PDF cuando un producto se enseña con sus tipos (que nada invada la cabecera ni el pie, que no se parta lo que cabe en una página y que no se pierda ni se repita ningún tipo al continuar). Los archivos generados se validan con herramientas externas (`git hash-object`, `qpdf`, `pypdf` y `openpyxl`); donde falte alguna, esas pruebas se saltan diciéndolo, y los archivos de muestra viajan en `tests/files/`.
- **Tipos estrictos sin compilar**: JSDoc con `// @ts-check` en todos los archivos; la tienda, el panel y el servidor se revisan además con `tsc --strict`.
- **15 pruebas en un navegador de verdad, dentro del proyecto y sin dependencias** (`npm run test:navegador`): Chrome sin interfaz manejado por su protocolo de depuración con un controlador propio de menos de 500 líneas, contra un servidor de pruebas que aplica la política de seguridad de `_headers` y sirve un catálogo de muestra. Comprueban que la tienda y el panel arrancan sin errores (ni de JavaScript ni de la política de seguridad), el camino de armar una lista con precio por mayor, el enlace de lista de un teléfono a otro, que «Mi lista» cabe en 360 × 640, que el botón de cada tarjeta queda en el mismo sitio en toda la fila, que las pestañas de marca cambian de producto y caben en un teléfono, y que el catálogo en PDF se genera con los tipos de cada producto.
- **Comprobación automática lista para activar** en GitHub Actions (`tools/ci/pruebas.yml`): tipos, pruebas, listas de módulos y navegador en cada cambio del programa. Viene apagada para no arriesgar la subida de quien publica con una clave sin permiso sobre los flujos; se activa en un minuto desde la web (ver la guía).
- **Pruebas de punta a punta** con Playwright durante el desarrollo: compras, publicación contra una API de GitHub simulada, cobro en línea con el motor real de Cloudflare (`wrangler`), la política de seguridad activa y el paso de una versión a la siguiente, en la tienda y en el panel, con el service worker anterior todavía al mando.
- **Accesibilidad**: HTML semántico, `<dialog>` nativo, foco visible, contraste WCAG AA, `prefers-reduced-motion` y uso completo con el teclado.
- **Rendimiento**: sitio estático en CDN, primera vista escrita en el servidor (sin saltos al cargar: CLS 0 medido en móvil y escritorio, también cuando las fotos pasan a ocupar su recuadro entero), fotos WebP en tres tamaños, `width` y `height` en las imágenes, y caché sin conexión. El JavaScript arranca **en dos tiempos**: primero se pinta la página y después se piden de una vez los casi cien módulos de la tienda; lo que no hace falta para comprar (el análisis del fondo de las fotos, las estadísticas) espera a los ratos libres del navegador. Medido en un teléfono modesto simulado con 4G, la tienda responde alrededor de un 20 % antes que pidiendo los módulos por rondas (18–23 % según la página), con el primer pintado igual.

## Seguridad

- **Content-Security-Policy** estricta (`_headers`): solo scripts del propio sitio, nada en línea, y conexiones solo al propio servidor y a GitHub. Los estilos dinámicos usan CSSOM para no necesitar `unsafe-inline`. Las páginas que generan las funciones repiten la misma política, y una prueba verifica que coincidan.
- **Precios calculados en el servidor**: el navegador solo envía qué productos y cuántos; el precio y el stock salen del catálogo publicado.
- **Pagos verificados y conciliados**: escribir `?pago=aprobado` en la dirección no sirve de nada; el servidor consulta el pago a Mercado Pago y solo marca el pedido como pagado si el código y el monto coinciden con lo que él mismo calculó. Reutilizar el número de un pago viejo con otra lista no engaña al panel, y ni el código ni el detalle de un pedido se entregan a quien solo conoce (o adivina) un número de pago.
- **Secretos fuera del repositorio**: la clave de Mercado Pago vive en Cloudflare, y el token de GitHub solo en el navegador de quien publica, limitado al repositorio.
- **Solo se guarda lo necesario, y solo el tiempo necesario**: la huella que frena los envíos en masa (un resumen de la IP y el día; la IP nunca se guarda) se borra a los dos días, y el nombre del Yape, a los dos años. Lo cuenta la [política de privacidad](privacidad.html) de la tienda, que describe lo que el programa hace de verdad.
- **Reclamos protegidos**: la lista solo se entrega a quien envía una clave de GitHub con permiso de escritura en el repositorio (el servidor se lo pregunta a GitHub); el formulario público tiene campo trampa y límite de envíos por persona, y los correos se arman sin posibilidad de inyectar cabeceras.
- **Entradas acotadas**: los cuerpos de las peticiones se leen por trozos con un tope de bytes (también los que no declaran su tamaño), y pedidos y cobros tienen un límite por persona y hora.
- **Estadísticas sin datos personales**: ni cookies, ni identificadores, ni direcciones IP; solo «tantas veces pasó esto hoy». No se cuenta a quien activa «No rastrear» o Global Privacy Control, ni al dueño, ni a los robots. La ruta pública que cuenta solo admite llamadas de la propia tienda, valida cada dato y tiene topes diarios; el informe solo se entrega con la clave del dueño.
- **El panel nunca trabaja con copias guardadas**: el service worker deja pasar a la red todo lo que pide una pestaña del panel, también los módulos y estilos que comparte con la tienda. Así no puede arrancar a medias ni editar con reglas antiguas justo después de una actualización.
- **Sin HTML con datos**: el DOM se construye con `textContent`, nunca con `innerHTML`.

## Decisiones técnicas

- **¿Por qué sin frameworks?** Para tener control total del resultado, cero dependencias que mantener y páginas livianas que seguirán funcionando dentro de diez años. Lo que la plataforma ya resuelve, como `<dialog>`, `:has()`, consultas de contenedor, CSSOM o `DecompressionStream`, se usa directamente.
- **¿Por qué GitHub como base de datos?** El catálogo de una tienda pequeña cambia unas pocas veces al día. Un JSON versionado da historial, opción de deshacer y despliegue gratis, sin servidor ni base de datos que pagar.
- **¿Por qué sin WebAssembly ni WebGPU?** Filtrar y ordenar cientos de productos tarda menos de un milisegundo en JavaScript; portarlo solo añadiría complejidad. Si el catálogo creciera a cientos de miles de productos, el índice de búsqueda sería lo primero que convendría portar.

## Ejecutar en local

Requiere Node 22 o superior (solo para las pruebas y los tipos). La tienda no necesita instalar nada.

```bash
npm start               # sirve la tienda en http://localhost:8080 (y el panel en /admin.html)
npm test                # 374 pruebas con node:test
npm run test:navegador  # 15 pruebas con Chrome sin interfaz (se saltan si no hay Chrome)
npm run typecheck       # verificación estricta de tipos sobre el JSDoc
npm run precarga        # regenera las listas de módulos que se piden por adelantado
npm run comprobar       # tipos, pruebas, listas de módulos y navegador: lo mismo que la comprobación automática
npm run dev:pagos       # tienda + Functions de Cloudflare en local (wrangler), para probar el cobro
```

Al añadir o quitar un módulo, o cambiar un `import`, ejecuta `npm run precarga`: reescribe las
listas de `modulepreload` de las páginas y la lista de módulos de la tienda (`js/boot/store-modules.js`).
Si se olvida, `npm test` falla y lo dice.

Al cambiar código (JS o CSS), sube `VERSION` en `sw.js`: así los navegadores que ya visitaron la
tienda descartan la copia guardada para usar sin conexión. Una tienda que esté abierta en ese
momento se recarga sola una vez para no mezclar HTML nuevo con JavaScript viejo (`js/update-boot.js`),
salvo que la persona tenga un diálogo abierto o esté escribiendo. El panel hace lo mismo
(`js/admin/update-boot.js`), salvo que haya cambios sin publicar.

## Documentación

- [**Guía del panel**](docs/GUIA-DEL-PANEL.md): cómo manejar la tienda día a día (publicar, precios, Excel, PDF, WhatsApp, Yape y Mercado Pago).
- [**Dirección visual**](DESIGN.md): paleta oklch tomada del logotipo, tipografía, composición y contraste.

## Autor

**Joel Pasapera** · [github.com/JoelPasapera](https://github.com/JoelPasapera)

Diseño, desarrollo, renders 3D y logotipo vectorial. ¿Te interesa el proyecto o quieres conversar?
Escríbeme por GitHub.
