# Núa: tienda virtual en JavaScript vanilla

Tienda general con catálogo, carrito y pedido, hecha solo con HTML, CSS y módulos ES, sin
frameworks ni dependencias. `index.html` es el archivo de arranque.

## Cómo abrirla

Los módulos ES y el catálogo JSON no cargan desde `file://`, así que hace falta un servidor estático:

```bash
python -m http.server 8080      # o: npx serve .
# abrir http://localhost:8080
```

Funciona tal cual en GitHub Pages, Cloudflare Pages o Netlify, porque el enrutado usa el hash (`#/`).

## Funciones

- **Catálogo** con 69 productos con imagen, organizados en 7 departamentos y 14 subcategorías,
  en cuadrícula o lista, con paginación y barra de departamentos bajo la cabecera.
- **Búsqueda instantánea** con sugerencias (combobox accesible): un árbol de prefijos (trie) escrito desde cero,
  campos con distinto peso, varias palabras a la vez (todas deben aparecer), sin distinguir tildes y tolerante a
  erratas al final de la palabra. La tecla `/` enfoca el buscador.
- **Filtros** combinables: árbol de categorías (departamento o subcategoría), marca, precio, valoración,
  con stock, en rebaja y favoritos, con conteos por opción, fichas para quitarlos y una hoja a pantalla
  completa en el móvil.
- **Orden** por relevancia, precio, valoración, novedad o nombre.
- **URL compartible:** filtros, orden y página viven en la URL (`#/?cat=tintas&orden=price-asc`), y cada
  producto tiene su enlace (`#/producto/<slug>`). El botón «Atrás» cierra la ficha.
- **Ficha de producto** con galería (miniaturas, flechas del teclado y deslizar en el móvil), migas de
  categoría, tallas en la ropa y el calzado, cantidad, ficha técnica, relacionados y avisos de stock.
- **Carrito** en cajón lateral: cantidades, quitar con «Deshacer», cupones, barra de progreso hacia el
  envío gratis y totales.
- **Checkout** con validación (celular peruano, correo, dirección), zonas de envío (Lima, Callao,
  provincias), Yape/Plin, transferencia o contra entrega, y comprobante con número de pedido.
  Es una demostración: no cobra nada ni pide datos de tarjeta.
- **Escaparate «Compra por departamento»** en la portada, con un collage de los productos más populares
  de cada departamento (se oculta al filtrar o buscar).
- **Segunda foto al pasar el cursor** sobre una tarjeta; se descarga solo la primera vez que se pasa.
- **Carrito que vende más:** sugiere hasta tres productos para llegar al envío gratis (el empujón más
  barato primero, del mismo departamento que el carrito; nunca agotados ni productos con talla).
- **Fechas de entrega reales** en la ficha, el pedido y el historial («entre el martes 24 y el miércoles
  25 de noviembre»), contando días hábiles de lunes a sábado y la hora de corte (14:00).
- **Compartir producto** con el menú nativo del teléfono o copiando el enlace.
- **Mis pedidos:** historial con detalle desplegable, fecha estimada y botón «Volver a comprar».
- **Funciona sin conexión e instalable (PWA):** service worker con caché del catálogo, el código y las
  imágenes; aviso al perder o recuperar la red. Para confirmar un pedido sí hace falta internet.
- **Favoritos, vistos hace poco, tema claro y oscuro**: se guardan en `localStorage`.

Cupones de prueba: `NUA10` (10 %), `ENVIOGRATIS` (desde S/ 50), `BIENVENIDA15` (S/ 15 desde S/ 100).

## Marca

- Logotipo vectorial: `assets/img/logo-hoja.svg` (el original está en `assets/img/logo-original.png`).
- Íconos de la app y de la pestaña generados a partir del mismo dibujo, sobre azul noche.
- Colores, tipografía y contraste: ver `DESIGN.md`.

## Catálogo: productos de aseo e imágenes

Núa es una tienda de **aseo personal con marca propia**. Todo el catálogo está dentro del proyecto:

```
data/catalogo.json          categorías (árbol) y 38 productos
assets/productos/<slug>/    una foto por variante (aroma, color) y una de grupo o de detalle,
                            cada una en 800 px y en miniatura de 360 px (WebP)
```

| Categoría | Subcategorías |
|---|---|
| Jabones y baño | Jabones en barra · Jabón líquido · Gel de ducha |
| Cuidado del cabello | Shampoo · Acondicionador · Tratamientos |
| Desodorantes | Roll-on · En barra · En spray |
| Cremas y piel | Cuidado corporal · Manos · Facial · Protección solar |
| Afeitado | Afeitadoras · Espumas y lociones · Brochas y accesorios |
| Toallas y accesorios | Toallas · Esponjas · Toallitas húmedas |
| Higiene bucal | (cepillo, pastas y enjuague) |
| Packs y regalos | (kit de baño, de afeitado y viajero) |

Las líneas de la marca (Núa Botánica, Men, Skin, Dental, Home y Kids) funcionan como filtro de marca.
Los aromas y colores son variantes con **foto propia**: al elegir otro aroma en la ficha, cambia la
imagen, y el carrito y los pedidos muestran el frasco del aroma elegido.

**Imágenes:** son renders 3D propios hechos con el estudio de `tools/estudio-3d` (three.js en Chrome,
solo como herramienta; la tienda no lo usa). Para añadir productos o cambiar precios y aromas, edita
`tools/estudio-3d/catalog_def.py` y ejecuta `python3 build.py ../..`: regenera las imágenes y el JSON.
También puedes editar `data/catalogo.json` a mano y usar fotos propias.

**Añadir un producto a mano:** crea su carpeta en `assets/productos/` y añade un objeto en `products`
de `data/catalogo.json`. Campos: `id`, `slug`, `name`, `brand`, `category` (id de una subcategoría o de
una categoría sin subcategorías), `price` y `compareAt` en **céntimos**, `rating`, `reviews`, `stock`,
`createdAt`, `tags`, `description`, `specs` (pares `["Característica", "Valor"]`), `thumbnail`,
`hoverThumbnail`, `images` y, si tiene aromas o colores, `variantName` y `variants`
(`{ "id": "lavanda", "label": "Lavanda", "color": "#7f6bbd", "image": "...", "thumbnail": "..." }`).
Un producto mal formado se descarta con un aviso en la consola, sin romper la tienda.

## Arquitectura

```
index.html                 arranque: estructura semántica y contenedores
sw.js · manifest.webmanifest  funcionamiento sin conexión e instalación como app
tools/estudio-3d/          herramienta interna que genera las imágenes del catálogo
package.json               solo scripts (start, test, typecheck); sin dependencias
tests/                     pruebas unitarias del dominio (node:test)
data/catalogo.json         catálogo (categorías y productos)
assets/productos/          imágenes de producto en WebP
DESIGN.md                  dirección visual (paleta, tipografía, composición)
jsconfig.json              verificación de tipos estricta de todo js/
css/
  layers.css               orden de las capas de cascada
  reset.css · fonts.css · tokens.css · base.css · layout.css · utilities.css
  components/              un archivo por componente
js/
  main.js                  construye los servicios y arranca los módulos
  theme-boot.js            aplica el tema antes de pintar (script clásico)
  types.js                 definiciones de tipo compartidas (JSDoc)
  core/                    infraestructura genérica
    store.js               almacén observable inmutable con selectores
    service-worker.js      registro del funcionamiento sin conexión
    router.js              enrutado por hash
    storage.js             localStorage tolerante a fallos
  lib/                     utilidades sin conocimiento del dominio
    trie.js                árbol de prefijos con pesos agregados
    text.js · format.js · debounce.js · dom.js
  data/                    carga del catálogo y reglas de negocio configurables
    catalog-loader.js · commerce-rules.js
  domain/                  lógica de negocio pura (sin DOM)
    catalog-repository.js · search-index.js · catalog-query.js
    query-codec.js · cart.js · pricing.js · checkout.js
    delivery.js · recommendations.js
  state/                   estado de la aplicación
    initial-state.js · actions.js · selectors.js
    persistence.js · url-sync.js · context.js
  ui/                      módulos de interfaz (uno por responsabilidad)
    components/            piezas reutilizables (tarjeta, imagen, galería, estrellas, precio, cantidad, diálogo)
    department-nav.js · department-showcase.js · catalog-status.js
    orders-dialog.js · connection-status.js
    search-box.js · filters-panel.js · catalog-toolbar.js · product-grid.js
    pagination.js · product-dialog.js · cart-drawer.js · checkout-dialog.js
    recent-list.js · header-badges.js · theme-toggle.js · toast.js · cart-commands.js
```

**Flujo de datos en un sentido:** la interfaz llama a una acción → la acción produce un estado nuevo →
los módulos suscritos con `store.select()` se repintan solo si cambió lo que les interesa. El dominio no
toca el DOM y la interfaz no calcula precios ni filtros.

**Para conectar un backend real**, cambia `CATALOG_URL` en `js/main.js` por la URL de tu API (que
devuelva la misma forma que `data/catalogo.json`) y envía el `Order` de `js/domain/checkout.js` a un endpoint.

## Pruebas y tipos

```bash
npm test             # 42 pruebas unitarias del dominio con node:test (sin instalar nada)
npm run typecheck    # verificación estricta de tipos con TypeScript sobre el JSDoc
```

Las pruebas (`tests/`) cubren el árbol de prefijos, la búsqueda, el árbol de categorías, los filtros y
el orden, la URL, el carrito, los precios y cupones, la validación del pedido, las fechas de entrega y
las sugerencias. Requieren Node 22 o superior.

## Sin conexión (service worker)

`sw.js` guarda la tienda en caché. Al publicar cambios, **sube `VERSION` en `sw.js`**: así los
navegadores que ya visitaron la tienda descartan la caché anterior. El service worker solo se activa
en `https://` o en `localhost`.

## Por qué sin WebAssembly ni WebGPU

El cálculo más pesado es filtrar y ordenar unas decenas o cientos de productos, que tarda menos de un milisegundo
en JavaScript. WASM o WebGPU solo añadirían complejidad sin una mejora apreciable. Si el catálogo creciera a
cientos de miles de productos, el índice de búsqueda sería lo primero que convendría portar.
