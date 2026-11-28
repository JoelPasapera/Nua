# Núa: catálogo virtual en JavaScript vanilla

Catálogo de productos de aseo con «Mi lista»: el cliente ve precios, elige productos, aromas y
cantidades, y envía su lista por WhatsApp (copiada, compartida o en captura) para hacer el pedido.
No hay envíos, cupones, pago ni cuentas de usuario. Hecho solo con HTML, CSS y módulos ES, sin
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
- **Mi lista** en cajón lateral: cantidades, aroma o color de cada producto, quitar con «Deshacer»,
  total y fecha de la lista. Botones **Compartir lista** (en el celular abre WhatsApp y otras apps) y
  **Copiar lista** (texto listo para pegar), o el cliente envía una captura de la pantalla.
- **Favoritos, vistos hace poco, tema claro y oscuro**: se guardan en `localStorage`.
- **Escaparate «Compra por categoría»** en la portada y **segunda foto al pasar el cursor**.
- **Funciona sin conexión e instalable (PWA).**

## Panel de productos (admin.html): pon tus fotos y tus precios

La tienda trae un panel para manejar el catálogo sin tocar código.

### Primera vez

1. Abre una terminal en la carpeta de la tienda y ejecuta `npm start` (o `python -m http.server 8080`).
2. Entra a **http://localhost:8080/admin.html** con **Chrome o Edge** en la computadora.
3. Si vas a usar solo tus productos: pulsa **Vaciar catálogo** (abajo a la izquierda). Si quieres
   conservar alguno de ejemplo, pulsa al menos **Quitar valoraciones de ejemplo**: las estrellas de
   ejemplo no son de clientes reales.

### Añadir o editar un producto

- **Nuevo producto** crea uno en blanco; o elige uno de la lista para editarlo.
- **Fotos:** arrástralas a la zona «Subir fotos» o haz clic para elegirlas (sirven las del celular).
  El panel las reduce a 800 px, crea la miniatura y las convierte a WebP, así la tienda carga rápido.
  La primera es la principal; cambia el orden con las flechas o con «Hacer principal».
- **Precio (S/):** escríbelo en soles, con punto o coma (`14.50` o `14,50`). Para ponerlo en
  **oferta**, llena el **precio anterior**: la tienda muestra el precio tachado y el % de rebaja.
- **Unidades disponibles:** con 0 aparece como agotado y no se puede comprar.
- **Variantes:** si vendes el mismo producto en varios aromas o colores, activa la casilla, escribe
  cada uno, marca un color de muestra si quieres y elige su foto.
- **Categoría:** elige una o crea otra con «Nueva categoría».

Los cambios se aplican al momento en el panel; la tienda no cambia hasta que guardas.

### Guardar

- **Guardar en la tienda** (o `Ctrl` + `S`): la primera vez elige la **carpeta de la tienda** (la que
  tiene `index.html`). El panel escribe ahí `data/catalogo.json` y las fotos nuevas en
  `assets/productos/`, y ofrece borrar las fotos que ya no usa ningún producto. Recarga la tienda
  (http://localhost:8080) para ver los cambios.
- **Descargar ZIP** (Firefox, Safari o si prefieres): descomprímelo **dentro** de la carpeta de la
  tienda y acepta reemplazar los archivos.

### Publicar

Sube la carpeta de la tienda a tu hosting (GitHub Pages, Cloudflare Pages, Netlify) como siempre.
El panel no puede cambiar nada en internet: solo escribe en tu computadora. Aun así puedes no subir
`admin.html` ni `js/admin/` si no quieres que se vea; la tienda funciona sin ellos.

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
Las valoraciones están en cero: la tienda solo muestra estrellas cuando un producto tiene reseñas.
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
admin.html                 panel de productos (fotos, precios, stock, variantes)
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
    query-codec.js · cart.js · order-list.js
  state/                   estado de la aplicación
    initial-state.js · actions.js · selectors.js
    persistence.js · url-sync.js · context.js
  ui/                      módulos de interfaz (uno por responsabilidad)
    components/            piezas reutilizables (tarjeta, imagen, galería, estrellas, precio, cantidad, diálogo)
    department-nav.js · department-showcase.js · catalog-status.js
    connection-status.js
  admin/                   panel de administración
    admin-state.js         estado editable (crear, editar, borrar, categorías)
    catalog-serializer.js  validación y escritura de data/catalogo.json
    image-processor.js · image-worker.js  fotos a WebP 800/360 px en un Worker
    image-store.js         fotos nuevas pendientes de guardar
    project-folder.js      escritura en la carpeta (File System Access API)
    zip-writer.js          creador de ZIP propio (CRC-32, sin dependencias)
    ui/                    lista, formulario, fotos, variantes, características, guardado
    search-box.js · filters-panel.js · catalog-toolbar.js · product-grid.js
    pagination.js · product-dialog.js · cart-drawer.js
    recent-list.js · header-badges.js · theme-toggle.js · toast.js · cart-commands.js
```

**Flujo de datos en un sentido:** la interfaz llama a una acción → la acción produce un estado nuevo →
los módulos suscritos con `store.select()` se repintan solo si cambió lo que les interesa. El dominio no
toca el DOM y la interfaz no calcula precios ni filtros.

**Para cargar el catálogo desde un servidor**, cambia `CATALOG_URL` en `js/main.js` por la URL de tu API (que
devuelva la misma forma que `data/catalogo.json`).

## Pruebas y tipos

```bash
npm test             # 42 pruebas unitarias del dominio con node:test (sin instalar nada)
npm run typecheck    # verificación estricta de tipos con TypeScript sobre el JSDoc
```

Las pruebas (`tests/`) cubren el panel (slugs, ZIP, validación y escritura del catálogo), el árbol de prefijos, la búsqueda, el árbol de categorías, los filtros y
el orden, la URL, «Mi lista» (operaciones, total y texto para compartir). Requieren Node 22 o superior.

## Sin conexión (service worker)

`sw.js` guarda la tienda en caché. Al publicar cambios, **sube `VERSION` en `sw.js`**: así los
navegadores que ya visitaron la tienda descartan la caché anterior. El service worker solo se activa
en `https://` o en `localhost`.

## Por qué sin WebAssembly ni WebGPU

El cálculo más pesado es filtrar y ordenar unas decenas o cientos de productos, que tarda menos de un milisegundo
en JavaScript. WASM o WebGPU solo añadirían complejidad sin una mejora apreciable. Si el catálogo creciera a
cientos de miles de productos, el índice de búsqueda sería lo primero que convendría portar.
