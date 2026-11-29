# Núa: catálogo virtual en JavaScript vanilla

Catálogo de productos de aseo con «Mi lista»: el cliente ve precios, elige productos, aromas y
cantidades, y envía el pedido con un botón al WhatsApp de la tienda. Puede pagarlo antes con Yape
(monto exacto, QR y celular a la vista) y adjuntar la captura. No hay envíos, cupones ni cuentas de usuario. Hecho solo con HTML, CSS y módulos ES, sin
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
- **Filtros** combinables: árbol de categorías (departamento o subcategoría), marca, precio (deslizador de
  dos extremos con histograma de cuántos productos hay en cada tramo, o escribiendo «Desde» y «Hasta»), valoración,
  con stock, en rebaja y favoritos, con conteos por opción, fichas para quitarlos y una hoja a pantalla
  completa en el móvil.
- **Orden** por relevancia, precio, valoración, novedad o nombre.
- **URL compartible:** filtros, orden y página viven en la URL (`#/?cat=tintas&orden=price-asc`), y cada
  producto tiene su enlace (`#/producto/<slug>`). El botón «Atrás» cierra la ficha.
- **Ficha de producto** con galería (miniaturas, flechas del teclado y deslizar en el móvil), migas de
  categoría, tallas en la ropa y el calzado, cantidad, ficha técnica, relacionados y avisos de stock.
- **Mi lista** en cajón lateral: cantidades, aroma o color de cada producto, quitar con «Deshacer»,
  total y fecha de la lista. **Enviar pedido por WhatsApp** abre el chat de la tienda con el pedido ya
  escrito; **Pagar con Yape** muestra el monto exacto (con «Copiar»), el QR, el celular y el titular, y
  al terminar envía el pedido con la nota «yapeé S/ … a nombre de …» para que el cliente adjunte la
  captura. También se puede copiar o compartir la lista.
- **Favoritos, vistos hace poco, tema claro y oscuro**: se guardan en `localStorage`.
- **Escaparate «Compra por categoría»** en la portada y **segunda foto al pasar el cursor**.
- **Funciona sin conexión e instalable (PWA).**

## Panel de productos (admin.html): pon tus fotos y tus precios

La tienda trae un panel para manejar el catálogo sin tocar código. El panel **publica directo en el
repositorio [JoelPasapera/Nua](https://github.com/JoelPasapera/Nua), siempre en su rama principal**,
y Cloudflare Pages vuelve a desplegar la tienda solo: no hay que descargar nada ni subir archivos a mano.

### Flujo de cada día

1. Abre **https://nua-35u.pages.dev/admin** (guárdalo en favoritos). Sirve cualquier navegador de
   computadora; Chrome o Edge si además quieres «Guardar en una carpeta».
2. Edita: productos nuevos, fotos, precios, stock, ofertas, borrar lo que ya no vendes.
3. Pulsa **Publicar en la tienda** (o `Ctrl` + `S`). En 1 o 2 minutos Cloudflare actualiza la tienda.

El panel siempre abre la última versión publicada (la lee directo de GitHub, sin esperar a que
Cloudflare termine de desplegar), así que puedes editar, publicar y seguir editando sin perder nada.

### Conectar con GitHub (una sola vez por computadora)

La primera vez que pulses **Publicar en la tienda** el panel te pedirá una clave de acceso:

1. Entra a <https://github.com/settings/personal-access-tokens/new> con tu cuenta.
2. **Token name:** «Panel Núa». **Expiration:** la fecha más lejana que te deje.
3. **Repository access:** *Only select repositories* → **Nua**.
4. **Permissions → Repository permissions → Contents:** *Read and write*.
5. **Generate token**, cópialo y pégalo en el panel. El repositorio ya viene puesto; solo se cambia
   en «Usar otro repositorio» si algún día mueves la tienda.

La clave solo sirve para ese repositorio y se guarda únicamente en el navegador de esa computadora.
Cuando venza, el panel te avisará: crea otra igual y pulsa **Cambiar** junto al nombre del repositorio.
Para que Cloudflare despliegue solo, el proyecto de Cloudflare Pages debe estar conectado a este
repositorio y a su rama principal (es lo normal si lo creaste con «Connect to Git»).
Si pierdes la computadora, bórrala desde la misma página de GitHub.

### Qué hace «Publicar»

- Revisa que no falte nada (nombre, precio, foto, categoría) y te lleva al producto incompleto.
- Sube **solo lo que cambió**: un cambio de precio sube un único archivo; una foto nueva, esa foto.
- Guarda todo en **un solo commit** («Panel: actualiza el catálogo…»): o entra todo o no entra nada,
  así la tienda nunca queda a medias.
- **Quita las fotos que ya no usa ningún producto.** Siguen en el historial de GitHub por si las
  necesitas (en el repositorio: *Commits* → el commit → *Browse files*).
- Si alguien cambió el catálogo en GitHub desde que abriste el panel (otra computadora, una edición
  a mano), te pregunta antes de reemplazarlo.
- Para **deshacer** una publicación: en GitHub abre el commit y usa *Revert*, o edita y vuelve a publicar.

### Añadir o editar un producto

- **Nuevo producto** crea uno en blanco; o elige uno de la lista para editarlo.
- **Fotos:** arrástralas a la zona «Subir fotos» o haz clic para elegirlas (sirven las del celular).
  El panel las reduce a 800 px, crea la miniatura y las convierte a WebP, así la tienda carga rápido.
  La primera es la principal; cambia el orden con las flechas o con «Hacer principal».
- **Precio (S/):** escríbelo en soles, con punto o coma (`14.50` o `14,50`). Para ponerlo en
  **oferta**, llena el **precio anterior**: la tienda muestra el precio tachado y el % de rebaja.
- **Unidades disponibles:** con 0 aparece como agotado.
- **Variantes:** si vendes el mismo producto en varios aromas o colores, activa la casilla, escribe
  cada uno, marca un color de muestra si quieres y elige su foto.
- **Categoría:** elige una o crea otra con «Nueva categoría».

### Compartir productos con foto y precio

El botón **Compartir** de cada producto da un enlace `https://nua-35u.pages.dev/p/<producto>`. Al
pegarlo en WhatsApp, Facebook o Instagram aparece una **tarjeta con la foto, el nombre, el precio y la
oferta**. Quien lo toca entra directo a la ficha del producto en la tienda.

- Las tarjetas (JPEG de 1200×630, unos 45 KB) las dibuja el panel **al publicar**, con el nombre y el
  precio de ese momento; se guardan junto a las fotos como `compartir-<id>.jpg`.
- La página `/p/…` la sirve una función de Cloudflare (`functions/p/[slug].js`) leyendo el catálogo
  publicado: un cambio de precio se refleja en unos minutos. También trae datos de producto para Google.
- La tienda publica `sitemap.xml` y `robots.txt` para los buscadores.
- WhatsApp guarda la vista previa de un enlace por un tiempo: si cambias el precio y vuelves a compartir
  el mismo enlace al mismo chat, puede mostrarse la tarjeta anterior durante un rato.

### Catálogo en PDF o imágenes

En el panel, **Catálogo PDF o imágenes** arma un catálogo con tus productos, fotos y precios actuales:

- **PDF (A4):** para mandar por WhatsApp o imprimir. Cada producto del PDF es un enlace a su página en
  la tienda, y el pie de cada página abre un chat de WhatsApp contigo.
- **Imágenes 1080×1350:** seis productos por imagen, para estados y publicaciones (se descargan en un ZIP).
- Eliges qué departamentos entran y si incluir los agotados. Se genera en tu navegador, sin subir nada.

### WhatsApp y Yape

En el panel, **WhatsApp y pagos** (barra lateral) cambia el número que recibe los pedidos, el celular
y el nombre de Yape, y el QR. Se guardan en `data/tienda.json` y se publican con el catálogo.

- **QR:** en Yape, menú → «Mi QR» → descárgalo o toma una captura, recórtala y súbela con «Subir QR».
- **El nombre** debe ser el que muestra tu Yape: el cliente lo compara antes de confirmar el pago.
- **Confirmar un pago:** cuando llegue el pedido con la nota «yapeé S/ …», revisa en tu app de Yape
  que el pago entró (monto y nombre) antes de despachar. La captura sola no prueba el pago.

### Cobro automático con Mercado Pago (tarjeta y Yape)

La tienda trae listo el **pago en línea**: el cliente pulsa «Pagar en línea (tarjeta o Yape)», paga en
la página de Mercado Pago, vuelve a la tienda y esta **confirma el pago con Mercado Pago** antes de
decir «¡Pago aprobado!». Luego el cliente envía el pedido por WhatsApp con el número de operación.

Cómo funciona por dentro (Cloudflare Pages Functions, carpeta `functions/`):

- `POST /api/pago/crear` recibe solo productos, aromas y cantidades; **los precios y el stock los toma
  del catálogo publicado**, así que nadie puede pagar menos editando la página. Crea el cobro en
  Mercado Pago y devuelve su dirección de pago.
- `GET /api/pago/estado?id=…` consulta el estado real del pago. Escribir `?pago=aprobado` en la
  dirección no sirve de nada: la tienda siempre pregunta aquí.
- La clave secreta vive solo en Cloudflare. El código compartido está en `server/`.

**Para activarlo (una vez):**

1. **Cuenta de vendedor en Mercado Pago:** créala en mercadopago.com.pe con tu DNI (o RUC) y tu cuenta
   bancaria para retirar el dinero.
2. **Credenciales:** entra a <https://www.mercadopago.com.pe/developers/panel/app> → *Crear
   aplicación* → elige pagos en línea con **Checkout Pro**. En *Credenciales de producción* copia el
   **Access Token** (empieza con `APP_USR-`). Hay también credenciales de prueba para ensayar sin dinero real.
3. **Ponlo en Cloudflare:** en el panel de Cloudflare → *Workers & Pages* → tu proyecto **nua** →
   *Settings* → *Variables and Secrets* → *Add* → tipo **Secret**, nombre `MP_ACCESS_TOKEN`, valor el
   Access Token, entorno **Production**. Guarda y vuelve a desplegar (por ejemplo, publicando desde el panel).
4. **Actívalo en la tienda:** en el panel, **WhatsApp y pagos** → marca «Mostrar Pagar en línea» →
   Aplicar → Publicar.
5. **Prueba con S/ 1:** crea un producto de prueba barato, págalo con tu Yape o tarjeta y revisa que
   llegue a tu cuenta de Mercado Pago. Luego bórralo.

Requisitos: el proyecto de Cloudflare Pages debe estar **conectado a GitHub** (las funciones no se
publican si subes la carpeta arrastrándola). Mercado Pago cobra una comisión por venta; revisa la
vigente en su web. Mercado Pago te avisa de cada venta en su app y por correo.

Para probar las funciones en tu computadora: crea un archivo `.dev.vars` con
`MP_ACCESS_TOKEN=TU_TOKEN_DE_PRUEBA` (está en `.gitignore`, nunca se sube) y ejecuta `npm run dev:pagos`.

### Otras formas de guardar (sin GitHub)

En el menú **Otras formas de guardar**:

- **Guardar en una carpeta** (Chrome o Edge): escribe en la carpeta de la tienda de tu computadora,
  útil si trabajas con el repositorio clonado o en local (`npm start` → http://localhost:8080/admin.html).
- **Descargar ZIP:** descomprímelo dentro de la carpeta de la tienda y acepta reemplazar los archivos.

### Seguridad

Cualquiera que conozca la dirección puede abrir `admin.html`, pero sin tu clave no puede publicar
nada. La clave nunca se sube al repositorio. Si prefieres que el panel no esté en internet, bórralo
del repositorio y úsalo en local con «Guardar en una carpeta».

## Marca

- Logotipo vectorial, trazado del original (`assets/img/logo-original.jpg`): `logo-nua.svg` completo, `logo-hoja.svg` (solo las hojas) y `logo-palabra.svg` (solo «NÚA»). `logo-nua.png` es una versión de 2000 px con fondo transparente para redes o impresión.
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
    catalog-source.js      de dónde se lee el catálogo (GitHub o el propio sitio)
    github/                publicación en GitHub sin dependencias
      git-blob.js          sha de Git y base64 (subir solo lo que cambió)
      github-config.js     conexión guardada en el navegador
      github-client.js     cliente REST mínimo con errores en español
      github-publisher.js  blobs → árbol → commit → rama (atómico, con reintento)
      publish-plan.js      qué subir y qué borrar (funciones puras)
    zip-writer.js          creador de ZIP propio (CRC-32, sin dependencias)
    media/                 imágenes dibujadas en canvas: tarjetas para compartir, carga de fotos, texto
    catalog-export/        catálogo PDF o imágenes: distribución, dibujo y escritor de PDF propio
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
npm test             # 73 pruebas unitarias del dominio con node:test (sin instalar nada)
npm run typecheck    # verificación estricta de tipos con TypeScript sobre el JSDoc
```

Las pruebas (`tests/`) cubren el panel (slugs, ZIP, validación y escritura del catálogo, sha de Git comparado con `git hash-object`, plan de publicación), el árbol de prefijos, la búsqueda, el árbol de categorías, los filtros y
el orden, la URL, «Mi lista» (operaciones, total y texto para compartir). Requieren Node 22 o superior.

## Sin conexión (service worker)

`sw.js` guarda la tienda en caché. Al publicar cambios, **sube `VERSION` en `sw.js`**: así los
navegadores que ya visitaron la tienda descartan la caché anterior. El service worker solo se activa
en `https://` o en `localhost`.

## Por qué sin WebAssembly ni WebGPU

El cálculo más pesado es filtrar y ordenar unas decenas o cientos de productos, que tarda menos de un milisegundo
en JavaScript. WASM o WebGPU solo añadirían complejidad sin una mejora apreciable. Si el catálogo creciera a
cientos de miles de productos, el índice de búsqueda sería lo primero que convendría portar.
