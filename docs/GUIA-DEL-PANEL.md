# Guía del panel de Núa

Cómo manejar la tienda día a día desde el panel (`/admin`): productos, fotos (de una en una o en
lote), precios, ofertas, Excel, catálogo PDF, WhatsApp, Yape, cobro en línea, pedidos, stock,
estadísticas, Google, dominio propio y política de privacidad. Para la parte técnica, ver el
[README](../README.md).

## Panel de productos

La tienda trae un panel para manejar el catálogo sin tocar código. El panel **publica directo en el
repositorio [JoelPasapera/Nua](https://github.com/JoelPasapera/Nua), siempre en su rama principal**,
y Cloudflare Pages vuelve a desplegar la tienda solo: no hay que descargar nada ni subir archivos a mano.

### Tutorial

La primera vez que abres el panel aparece un recorrido de un minuto que señala cada parte: la lista,
el editor, las herramientas y el botón de publicar. Avanza con **Siguiente** (o la flecha →), vuelve
con **Atrás** (←) y sal con **Esc** o **Saltar tutorial**. Para verlo otra vez, pulsa **Tutorial**
arriba a la derecha.

### Flujo de cada día

1. Abre **https://nua-oficial.pages.dev/admin** (guárdalo en favoritos). Sirve cualquier navegador de
   computadora; Chrome o Edge si además quieres «Guardar en una carpeta».
2. Edita: productos nuevos, fotos, precios, stock, ofertas, borrar lo que ya no vendes.
3. Pulsa **Publicar en la tienda** (o `Ctrl` + `S`). En 1 o 2 minutos Cloudflare actualiza la tienda.

El panel siempre abre la última versión publicada (la lee directo de GitHub, sin esperar a que
Cloudflare termine de desplegar), así que puedes editar, publicar y seguir editando sin perder nada.

### Tu clave de GitHub (una sola vez por dispositivo)

La primera vez que pulses **Publicar en la tienda**, el panel te pedirá tu clave de GitHub
(«Ingresa tu clave de GitHub»). Si aún no la tienes, los pasos están en el mismo aviso:

1. Entra a <https://github.com/settings/personal-access-tokens/new> con tu cuenta.
2. **Token name:** «Panel Núa». **Expiration:** la fecha más lejana que te deje.
3. **Repository access:** *Only select repositories* → **Nua**.
4. **Permissions → Repository permissions → Contents:** *Read and write*.
5. **Generate token**, cópialo y pégalo en el panel. El repositorio es fijo (`JoelPasapera/Nua`):
   el panel solo pide la clave.

**Si publicas con otra cuenta de GitHub** (por ejemplo, la cuenta del negocio invitada como
colaboradora del repositorio), los pasos son otros. La clave nueva («fine-grained») solo llega a
repositorios cuyo dueño es la propia cuenta, así que con una cuenta colaboradora no funciona:

1. Con la cuenta colaboradora, acepta la invitación en <https://github.com/JoelPasapera/Nua/invitations>
   (o desde el correo de GitHub). Hasta aceptarla, esa cuenta no tiene acceso.
2. Crea una **clave clásica** en <https://github.com/settings/tokens/new?scopes=repo&description=Panel%20N%C3%BAa>
   (ya trae marcado el permiso **repo**), elige la duración y pulsa **Generate token**.
3. Pégala en el panel. Empieza con `ghp_`.

La clave solo sirve para ese repositorio y se guarda únicamente en el navegador de esa computadora.
Cuando venza, el panel te avisará: crea otra igual y pulsa **Cambiar clave**, debajo del botón
«Publicar en la tienda». **Quitar clave** la borra de ese dispositivo.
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
- **Si la conexión falla un momento, o GitHub pide una pausa** (pasa al subir muchas fotos seguidas),
  el panel espera y reintenta solo, y te dice cuántos segundos faltan. Si la pausa es larga, te
  avisa para que publiques más tarde: lo que ya se subió no se vuelve a subir.
- **Si cambias algo mientras se está publicando**, ese cambio no entra en esa publicación: el panel
  te lo dice («Cambiaste algo mientras se publicaba») y deja el aviso de cambios sin publicar.
- Para **deshacer** una publicación: en GitHub abre el commit y usa *Revert*, o edita y vuelve a publicar.

### Cuántas veces puedes publicar al mes

Cada publicación hace que Cloudflare vuelva a construir la tienda, y su plan gratuito lo hace
**hasta 500 veces al mes**. Parece mucho, pero publicando tras cada cambio pequeño se gasta rápido:
con unas quince publicaciones al día ya no alcanza para el mes.

Debajo del botón **Publicar en la tienda** el panel muestra la cuenta: «Publicaciones este mes:
37 de 500». La saca del historial de GitHub (cada publicación es un commit).

- **Con margen**, es solo un dato.
- **Desde 400**, el texto cambia de color y te recuerda juntar varios cambios en cada publicación.
  El aviso de «Publicado» también dice cuántas van.
- **Al llegar a 500**, el panel te pregunta antes de publicar. Tus cambios se guardan igual en
  GitHub, pero puede que Cloudflare no actualice la tienda hasta que empiece el mes siguiente (el
  contador vuelve a cero el día 1) o hasta que amplíes el plan.

La mejor costumbre: edita todo lo que tengas que editar y **publica una vez al terminar**. El panel
no pierde lo que vas cambiando mientras no cierres la pestaña.

La cuenta es aproximada y solo mira esta tienda. Si en la misma cuenta de Cloudflare tienes otros
sitios, sus publicaciones podrían gastar del mismo tope. En tu panel de Cloudflare, *Workers &
Pages* → el proyecto → *Deployments* lista cada despliegue con su fecha.

### Añadir o editar un producto

- **Nuevo producto** crea uno en blanco; o elige uno de la lista para editarlo.
- **Fotos:** arrástralas a la zona «Subir fotos» o haz clic para elegirlas (sirven las del celular).
  El panel las convierte a WebP y guarda cada una en tres tamaños, así la tienda carga rápido y se
  ve nítida: **480 px** para las tarjetas del catálogo, **800 px** para la ficha y **1600 px** para
  cuando el cliente toca la foto y la amplía (esta última solo si tu foto es lo bastante grande, y
  solo se descarga al ampliar).
  La primera es la principal; cambia el orden con las flechas o con «Hacer principal».
  **Medida ideal:** cuadrada (1:1), de **1600 × 1600 px o más** (mínimo 800 × 800). Con el celular,
  toma la foto en modo cuadrado o recórtala a cuadrado, con el producto centrado y sin reducirla
  antes de subirla. El recuadro de la tienda es cuadrado en todas partes: tarjeta, ficha, «Mi
  lista» y relacionados.
  **Ampliar la foto:** en la ficha, el cliente toca la foto y se abre a pantalla completa; la
  amplía con dos dedos, con la rueda del ratón o con un doble toque, para leer la etiqueta o ver la
  textura. Con una foto de 800 px se ve bien pero al ampliar no hay más detalle; con 1600, sí.
  **Qué fotos sirven:** las tres, y se pueden mezclar.
  - *Afiche o publicidad de la marca* y *foto con fondo blanco*: ocupan el recuadro entero, de borde
    a borde. Nunca se recortan (un afiche trae texto). Si la foto no es cuadrada se muestra entera y
    lo que falte para completar el cuadrado se pinta prolongando el fondo de la propia foto: un
    afiche apaisado queda con su mismo fondo arriba y abajo, no con papel cuadriculado.
  - *Recorte con fondo transparente (PNG)*: el producto queda sobre el papel cuadriculado de la
    tienda, como los productos de ejemplo.

  La tienda lo decide sola al mirar el borde de cada foto; no hay que marcar nada. En el panel la
  foto ya se ve como la verá el cliente. **Al subirla, el panel avisa** (sin rechazarla) si mide
  menos de 800 px —se verá borrosa— o si no es cuadrada. Para que un afiche llene el recuadro por sí
  solo, prepáralo cuadrado.
  Las fotos que subiste con una versión anterior del panel siguen funcionando igual; solo las
  nuevas llevan la versión para ampliar. Si quieres que una antigua también la tenga, vuelve a
  subirla.
  Las fotos con fondo se guardan con la palabra `fondo` en el nombre del archivo
  (`k3x9.fondo.webp`): así la tienda sabe cómo mostrarlas antes de descargarlas y aparecen llenando
  su recuadro desde el primer instante. No cambies ese nombre a mano.
- **Precio (S/):** escríbelo en soles, con punto o coma (`14.50` o `14,50`). Para ponerlo en
  **oferta**, llena el **precio anterior**: la tienda muestra el precio tachado y el % de rebaja.
- **Unidades disponibles:** con 0 aparece como agotado.
- **Precio por mayor** (opcional): para quien lleva varias unidades. Pulsa **Añadir precio por
  mayor** y escribe desde cuántas unidades y cuánto cuesta cada una: «Desde 6 unidades, S/ 16 cada
  una». Puedes poner hasta cuatro escalones (6, 12, 24…): cada uno debe pedir más unidades y costar
  menos que el anterior, y todos menos que el precio normal. Debajo, el panel te dice cómo quedará en
  la tienda o qué hay que corregir.
  - Cuentan las unidades de **todo el producto**: 4 de un aroma y 2 de otro son 6. Los tipos con
    precio propio quedan fuera: ni suman ni reciben el precio por mayor.
  - En la tienda, la tarjeta lo anuncia («6 o más: S/ 16.00 c/u»); la ficha enseña todos los
    escalones y cuánto falta para el siguiente; y «Mi lista» aplica el precio sola, lo marca («por
    mayor», con el precio normal tachado) y avisa cuando faltan pocas unidades para pagar menos. El
    catálogo en PDF también lo anuncia, sobre la foto.
  - Nunca sube un precio: si el producto está en oferta por debajo de un escalón, vale la oferta.
  - El cobro en línea y los pedidos registrados usan el mismo precio: lo calcula el servidor con tu
    catálogo, no el teléfono del cliente.
  - En el buscador de la lista del panel, escribe **por mayor** para ver solo los que lo tienen.
  - Si vendes por cantidad, revisa también el **máximo de unidades por producto** (más abajo, en
    «Cómo comprar y entregas»): de fábrica la tienda deja pedir hasta 20 de cada uno.
- **Foto principal:** es la primera, la que se ve en la tarjeta de la tienda. Si vendes varios
  tipos de un mismo producto, usa como principal una foto de **todos juntos**. Para cambiarla, sube
  la foto nueva y pulsa **Hacer principal** debajo de ella (el botón aparece cuando hay más de una).
- **Variantes:** si vendes el mismo producto en varios tipos, aromas o presentaciones:
  1. Activa la casilla «Este producto tiene variantes».
  2. En «¿Qué cambia entre variantes?» elige **Tipo**, Aroma, Presentación, Color, Talla o Tamaño.
     Si ninguno encaja, elige **Otro…** y escribe el nombre. Es lo que verá el cliente:
     «Tipo: Anticaspa».
  3. Escribe el nombre de cada uno y **pulsa su cuadro para subir su foto**. Esa foto se suma a las
     del producto, pero la principal no cambia. También puedes elegir una de las fotos ya subidas en
     el desplegable de debajo.
  4. «Añadir tipo» suma otro.
  5. **Precio propio** (opcional): si un tipo cuesta distinto que el producto —otra presentación,
     por ejemplo 180 ml frente a 375 ml—, escribe su precio en su fila. Vacío, vale el del producto.
     Con precios distintos, la tarjeta de la tienda anuncia el más bajo: «Desde S/ 10.00».
  6. **Agotado**: pulsa **Agotado** en la fila del tipo que se te terminó. El botón queda lleno y la
     foto del tipo, en gris con la franja «Agotado», para verlo de un vistazo; otro clic lo vuelve a
     poner a la venta. En la tienda sigue en la lista, apagado, con el rótulo **AGOTADO** en grande y
     sin poder pedirse; el resto se vende normal. Si los marcas todos, el producto entero sale
     agotado. En la lista del panel, el producto lleva la nota «Se agotó 1 tipo» (o los que sean).

  En la tienda, la tarjeta muestra la foto principal con el botón **Elegir**. Al abrirla, el cliente
  ve **una fila por tipo** con su foto, su nombre y su cantidad: marca cuántas unidades quiere de
  cada uno (3 de este, 6 de aquel) y las añade todas con un solo botón, que se queda fijo al pie y
  dice cuántas son y cuánto suman. Al tocar la foto de un tipo se abre a pantalla completa, con su
  nombre, para leer la etiqueta. Las fotos de los tipos ya no se repiten en la galería de arriba.

  Las unidades disponibles son del producto entero: 5 unidades son 5 entre todos sus tipos, y la
  tienda no deja pedir más. El precio propio de un tipo no cambia con las ofertas del producto;
  **Precios en bloque → Subir o bajar** sí lo mueve, en la misma proporción.
- **Categoría:** elige una o crea otra con «Nueva categoría». Un producto nuevo no trae ninguna
  puesta («Elige una categoría…») y no se puede publicar sin elegirla: así ninguno acaba en la
  primera de la lista por olvido.
- **Marca o línea:** si la dejas vacía, en la tienda sale como «Núa». Si vendes un producto de otra
  marca, escríbela, y **siempre igual** (da lo mismo «Savital» que «savital»; «Savital Perú» ya es
  otra marca). Con eso basta para que la tienda junte sus productos:
  - En la ficha de cada uno aparecen arriba **pestañas con las demás líneas de la marca** («Savital:
    Shampoo · Acondicionador · Crema de peinar · Tratamientos»). El cliente pasa de una a otra con
    un toque, sin cerrar la ficha ni volver a buscar. Van primero las del mismo departamento.
  - El rótulo de cada pestaña es el nombre del producto **sin la marca delante**: «Savital Shampoo»
    sale como «Shampoo». Por eso conviene nombrar así los productos de marca: *marca + qué es*.
    Si el nombre es solo la marca («Head & Shoulders»), la pestaña dice su categoría.
  - El nombre de la marca, en la ficha, lleva a **todo lo de esa marca** en el catálogo, con su
    título y su resumen («Savital: 2 productos de shampoo y acondicionador. Desde S/ 10.00…»). Esa
    dirección se puede compartir: `https://nua-oficial.pages.dev/#/?marca=Savital`.
  - No hay nada que activar: con un solo producto de una marca no salen pestañas; al publicar el
    segundo, aparecen solas. Con más de ocho, la ficha enseña ocho y un botón «Ver los N».
- **Enlace del producto:** se crea solo a partir del nombre (`/p/jabon-de-avena-100-g`). Mientras el
  producto no se haya publicado, el enlace sigue al nombre si lo corriges. Al publicarlo por primera
  vez queda fijo, aunque después le cambies el nombre: así no se rompen los enlaces que ya
  compartiste ni los que Google tiene guardados. «Ver en la tienda» aparece cuando ya está publicado.
  El enlace se ve bajo el nombre. Si quedó mal (una sola letra, un nombre antiguo), pulsa **Usar el
  nombre actual en el enlace**: el panel te muestra el cambio y lo confirma contigo, porque el
  enlace anterior deja de abrir el producto. Publica y vuelve a compartir el nuevo.
- **Visibilidad:** dos casillas, debajo de las variantes.
  - **Destacar** pone el producto entre los primeros de la portada y de su categoría. Sirve para
    abrir la tienda con lo que más te interesa vender. Úsalo en pocos: si todos destacan, ninguno
    destaca. Un destacado sin unidades no encabeza nada, y cuando el cliente busca u ordena por
    precio, manda lo que él eligió.
  - **Ocultar de la tienda** lo deja en tu catálogo pero fuera de la tienda: no tiene tarjeta ni
    ficha, no sale en el buscador ni en Google, y no se puede pedir. Sirve para preparar un producto
    con calma o para retirarlo un tiempo sin borrarlo. En la lista del panel queda apagado, con la
    nota «Oculto». Para volver a mostrarlo, quita la casilla y publica.

  En la lista del panel puedes escribir **oculto**, **destacado**, **agotado** u **oferta** en el
  buscador para ver solo esos productos.

### Seleccionar varios productos

**Seleccionar varios**, junto al número de productos de la lista, convierte cada fila en una casilla.

- Marca con un clic en cualquier parte de la fila. Con **Mayús + clic** marcas todo el tramo desde
  el último que tocaste. Con el teclado: tabulador y barra espaciadora.
- Atajos: **Todos los de la lista** (los que se ven; si hay una búsqueda escrita, solo esos),
  **Los de ejemplo** (los productos de muestra con los que viene la tienda) y **Ninguno**.
- Con algo marcado puedes **Mover a…** otra categoría, **Agotar** (pone el stock en 0),
  **Ocultar** (los saca de la tienda sin borrarlos; si todos los marcados ya están ocultos, el
  botón dice **Mostrar** y los devuelve) o **Eliminar**. Eliminar pide confirmación.
- Cada acción deja un aviso con **Deshacer**. Nada llega a la tienda hasta que publicas.
- **Listo** vuelve a la lista normal.

Al recorrer la lista, las herramientas de arriba se van y **el buscador y estos botones se quedan a
la vista**, así que puedes marcar productos del final sin volver a subir.

Para quitar de una vez los productos de ejemplo: *Seleccionar varios* → *Los de ejemplo* → *Eliminar*.
Si prefieres conservarlos como modelo mientras cargas los tuyos, elige *Ocultar* en lugar de
*Eliminar*: desaparecen de la tienda y siguen en el panel.
Un producto deja de contar como «de ejemplo» en cuanto le subes una foto tuya.

### Fotos en lote

**Fotos en lote** sirve para subir de una vez las fotos de muchos productos. Arrastra las fotos al
diálogo (o pulsa «Elegir fotos») y el panel propone a qué producto va cada una **por el nombre del
archivo**:

| El archivo se llama | Va a |
| --- | --- |
| `p039.jpg` | el producto con ese código (el código está sobre el nombre, en el editor) |
| `p039-2.jpg`, `p039 (3).jpg` | el mismo producto, como segunda y tercera foto |
| `jabon-de-avena-100-g.jpg` | el producto con ese enlace |
| `Jabón de avena 100 g.jpg` | el producto con ese nombre |
| `jabon avena.jpg` | el producto que más se le parece, si solo hay uno: el panel lo marca como «nombre parecido: compruébalo» |
| `IMG_20261130_101523.jpg` | ninguno: queda arriba, «sin producto», para que lo elijas o no se suba |

- Puedes **corregir** cualquier foto con el selector de su derecha, o dejarla en «No subir esta foto».
- Las fotos nuevas se añaden **detrás** de las que el producto ya tiene. Marca «Quitar las fotos
  que esos productos ya tienen» para reemplazarlas. Las fotos de ejemplo se quitan siempre.
- **Subir** las optimiza una por una (las mismas tres medidas de siempre) y te muestra el avance.
  Si cancelas a medias, no cambia ningún producto.
- Al terminar, un aviso dice cuántas se pusieron y en cuántos productos, y cuáles no se pudieron
  leer. Tiene **Deshacer**. Como siempre, se ven en la tienda cuando publicas.

Lo más cómodo: renombra las fotos en tu computadora con el código de cada producto antes de
arrastrarlas. Si descargas el catálogo en Excel, ahí tienes la lista de códigos.

### Lo que conviene revisar antes de publicar

El panel distingue dos cosas:

- **Lo que impide publicar** (falta el nombre, el precio, la foto o la categoría): sale en una lista
  y te lleva al producto. Los productos incompletos llevan un «!» en la lista.
- **Lo que conviene arreglar** y no impide nada. Sobre la lista aparece «N cosas por revisar»;
  púlsalo para ver los avisos agrupados. Y al abrir un producto, sus avisos salen arriba del
  formulario, en «Conviene revisar».

Los avisos son estos:

| Aviso | Qué mira |
| --- | --- |
| Productos de ejemplo | Quedan productos de muestra a la vista en la tienda. Trae un botón que los deja marcados para eliminarlos u ocultarlos. |
| Datos de la tienda | Falta la razón social, el RUC, la dirección o el correo, no has contado cómo se compra, o la portada sigue con el texto de ejemplo cuando ya vendes productos tuyos. Trae un botón que abre «Datos de la tienda». |
| Categoría que no parece la suya | El nombre del producto no tiene nada que ver con su categoría y en cambio nombra a otra (un «Shampoo» entre los jabones). Al abrir el producto, un enlace lo pasa a la categoría sugerida. |
| Nombre que no dice qué es | Nombres de una sola palabra o de siglas («H y S»), o que todavía terminan en «(copia)». |
| Nombres repetidos | Dos productos que se llaman igual. |
| Enlace que no corresponde al nombre | El enlace se quedó en una letra (`/p/h`) o habla de otro producto. Se arregla con «Usar el nombre actual en el enlace». |
| Sin descripción | Vacía, o de una o dos palabras. |

La primera vez que publicas con avisos pendientes, el panel te los enseña y eliges **Revisar
ahora** o **Publicar de todos modos**. Los que ya viste **no vuelven a interrumpir**: solo
pregunta otra vez cuando aparece uno nuevo. Siguen todos en «N cosas por revisar».

Los avisos no revisan uno por uno los productos de ejemplo (se van a quitar) ni los ocultos (la
tienda no los enseña), y ante la duda callan: es preferible un aviso de menos que acostumbrarte a
ignorarlos.

### Ofertas con fecha de fin

En la ficha de un producto, al llenar el **precio anterior** aparece **«La oferta termina»**. Pasado
ese día (hora de Lima), la oferta se quita sola: la tienda, el cobro en línea y los enlaces para
compartir vuelven al precio normal a la vez, sin que tengas que publicar nada. Mientras dura, la
ficha muestra «Oferta hasta el domingo 6 de diciembre».

### Categorías

El botón **Categorías** abre el árbol de la tienda: los **departamentos** (las secciones principales)
y, dentro, sus **subcategorías**. Desde ahí puedes:

- **Renombrar**: escribe el nombre nuevo en su casilla. El enlace de la categoría (`?cat=…`) no
  cambia, así que lo que ya compartiste sigue funcionando.
- **Añadir**: «+ Añadir subcategoría» dentro de un departamento, o «+ Añadir departamento» al final.
- **Ordenar** con las flechas ↑ ↓: el orden es el mismo que verá el cliente en la tienda.
- **Mover** con «Mover a…»: pasar una subcategoría a otro departamento o convertirla en
  departamento. Un departamento que ya tiene subcategorías no se puede meter dentro de otro.
- **Eliminar**: si la categoría tiene productos, eliges a qué categoría pasarlos antes de borrarla.
  Al eliminar un departamento se van también sus subcategorías.

Nada se aplica hasta pulsar **Guardar**, y después aún puedes **Deshacer** desde el aviso. Como
cualquier cambio, se ve en la tienda cuando publicas.

### Precios en bloque

**Precios en bloque** cambia muchos productos a la vez, por departamento o subcategoría (o todos):

- **Subir o bajar** un porcentaje o un monto en soles (si un producto está en oferta, se mueve su
  precio normal y se conserva el mismo descuento). Si alguna variante tiene **precio propio**, se
  mueve también, en la misma proporción; el diálogo te lo avisa antes de aplicar.
- **Poner en oferta** con un % de descuento y, si quieres, fecha de fin (propone el próximo domingo).
  La oferta rebaja el precio del producto: una variante con precio propio se queda con el suyo.
- **Quitar las ofertas**: vuelve el precio anterior.
- **Redondeo** a .90 (S/ 14.90), a 10 céntimos o sin redondear. En ofertas se redondea hacia abajo,
  para que el descuento real nunca sea menor que el anunciado.

Antes de aplicar ves la lista de cambios (antes → después), y después puedes **deshacer**.

### Excel: importar o descargar

En **Excel**:

1. **Descargar mi catálogo en Excel** baja un `.xlsx` con Código, Nombre, Categoría, Marca, Precio,
   Precio anterior, Oferta hasta, Stock y Descripción.
2. Cambias lo que quieras en Excel (o Google Sheets) y lo **subes**. Solo cambia lo que tocaste.

También sirve la **lista de un proveedor** (.xlsx o .csv): el panel reconoce columnas aunque se llamen
distinto («Descripción», «P. venta», «Cant.», «Cód.»), salta los títulos de arriba y entiende precios
como `S/ 14,50` o `1.234,50` y fechas `6/12/2026`. Puedes corregir qué columna es cada dato. Los
productos se emparejan por **código** o, si no hay, por **nombre** (sin importar tildes ni
mayúsculas). Ves cuántos se actualizan, cuántos se crean y qué filas se ignoran y por qué, y después
puedes deshacer. Los productos nuevos llegan sin foto: el panel no deja publicar hasta que la tengan.
Los `.xls` antiguos hay que guardarlos antes como `.xlsx`.

### Compartir productos con foto y precio

El botón **Compartir** de cada producto da un enlace `https://nua-oficial.pages.dev/p/<producto>`. Al
pegarlo en WhatsApp, Facebook o Instagram aparece una **tarjeta con la foto, el nombre, el precio y la
oferta**. Quien lo toca entra directo a la ficha del producto en la tienda.

- Las tarjetas (JPEG de 1200×630, unos 45 KB) las dibuja el panel **al publicar**, con el nombre y el
  precio de ese momento; se guardan junto a las fotos como `compartir-<id>-<huella>.jpg`. La huella
  resume lo que muestra la tarjeta (nombre, precio, oferta, stock y foto): si nada de eso cambió,
  la tarjeta ya está en GitHub y **no se vuelve a dibujar ni a subir**. Solo se dibujan las de
  productos nuevos o modificados, cuatro a la vez, y los archivos se suben también de cuatro en
  cuatro. Cuando una tarjeta se reemplaza, la vieja se borra sola.
- La página `/p/…` la sirve una función de Cloudflare (`functions/p/[slug].js`) leyendo el catálogo
  publicado: un cambio de precio se refleja en unos minutos. Es la tienda completa con la ficha abierta.
- WhatsApp guarda la vista previa de un enlace por un tiempo: si cambias el precio y vuelves a compartir
  el mismo enlace al mismo chat, puede mostrarse la tarjeta anterior durante un rato.

### Compartir una lista ya armada

«Mi lista» tiene, al final de los productos, el enlace **Copiar enlace**. Copia una dirección como
`https://nua-oficial.pages.dev/#/lista/p005.coco.4/p039.2`, que **abre esa misma lista en otro
teléfono**. Sirve para:

- **Armarle el pedido a un cliente.** Abre tu tienda, pon en la lista lo que te pidió por chat, copia
  el enlace y envíaselo. Él lo abre, revisa, cambia cantidades si quiere y te envía el pedido.
- **Publicar un conjunto** («kit de limpieza», «lo de cada mes»): un solo enlace en tu estado o en una
  publicación carga todos sus productos.
- Que un cliente le pase su lista a otra persona antes de pedir. En el celular, **Compartir** manda
  el texto de la lista junto con el enlace.

Quien abre el enlace ve qué trae, **a precios de hoy**, y decide: **Usar esta lista** o, si ya tenía
productos, **Sumar a mi lista** o **Reemplazar mi lista**. Nada cambia hasta que acepta, y después
puede deshacerlo. Si su lista ya tenía todo lo del enlace, la tienda se lo dice y no duplica nada.

- El enlace lleva solo qué productos y cuántas unidades, **nunca precios**: si mañana cambias un
  precio, quien lo abra verá el nuevo.
- Lo que ya no se pueda llevar (un producto que ocultaste o borraste, un tipo agotado, más unidades
  de las que quedan) no se carga, y se le avisa cuántas unidades faltan.
- Admite hasta 60 líneas por enlace (cada tipo de un producto es una línea). Con más, «Mi lista»
  lo avisa y propone «Copiar lista», que copia el texto.
- No hace falta publicar nada: funciona con los productos que ya están en la tienda.

### Catálogo en PDF o imágenes

En el panel, **Catálogo PDF o imágenes** arma un catálogo con tus productos, fotos y precios actuales:

- **PDF (A4):** para mandar por WhatsApp o imprimir. Cada producto del PDF es un enlace a su página en
  la tienda, y el pie de cada página abre un chat de WhatsApp contigo.
- **Imágenes 1080×1350:** hasta seis productos por imagen, para estados y publicaciones (se descargan en un ZIP).
- Eliges qué departamentos entran y si incluir los agotados. Se genera en tu navegador, sin subir nada.
- Los productos con **precio por mayor** lo llevan anotado sobre la foto («6 o más: S/ 16.00 c/u»).
- **Mostrar los tipos de cada producto** (viene marcado): un producto cuyos tipos tienen foto ocupa
  una fila entera, con su foto principal, su nombre y su precio a la izquierda y, al lado, **cada
  tipo con su foto y su nombre**. Así quien recibe el catálogo ve los catorce shampoos, no solo la
  foto de todos juntos.
  - Con pocos tipos, sus fotos salen grandes; con muchos, más pequeñas, para que quepan en la fila.
  - Un producto con sus tipos **no se parte entre dos páginas** si cabe en una. Si tiene más tipos
    de los que entran en una página, sigue en la siguiente con su nombre, «(continuación)» y su precio.
  - Los tipos **agotados no salen**, salvo que marques «Incluir productos agotados»: entonces van
    apagados y con la etiqueta «Agotado».
  - Si los tipos cuestan distinto, cada uno lleva su precio debajo del nombre.
  - Los tipos sin foto propia (aromas con solo el nombre o un color) siguen como antes: sus nombres
    van en una línea de la tarjeta («3 aromas: Lavanda, Coco, Menta»).
  - El catálogo sale más largo (cada producto con tipos ocupa su fila). Si quieres la versión corta,
    de una tarjeta por producto, desmarca la casilla.

### WhatsApp y Yape

En el panel, **Datos de la tienda** (barra lateral) cambia el número que recibe los pedidos, el celular
y el nombre de Yape, el QR y los datos legales del Libro de Reclamaciones. Se guardan en
`data/tienda.json` y se publican con el catálogo.

- **QR:** en Yape, menú → «Mi QR» → descárgalo o toma una captura, recórtala y súbela con «Subir QR».
- **El nombre** debe ser el que muestra tu Yape: el cliente lo compara antes de confirmar el pago.
- **Confirmar un pago:** cuando llegue el pedido con la nota «yapeé S/ …», revisa en tu app de Yape
  que el pago entró (monto y nombre) antes de despachar. La captura sola no prueba el pago.

### Cómo comprar y entregas

Lo que todo cliente pregunta antes de pedir: ¿llegan a mi distrito?, ¿cuánto demora?, ¿cómo pago?
Escríbelo una vez en **Datos de la tienda → Cómo comprar y entregas** y la tienda lo muestra sola:

| Campo | Qué poner | Ejemplo |
|---|---|---|
| Zona de entrega | Dónde entregas | `Lima Metropolitana` |
| Plazo y costo del envío | Cuánto tarda y cuánto cuesta | `De 24 a 48 horas. Desde S/ 8 según el distrito.` |
| Recojo | Solo si se puede pasar a recoger | `Gratis en nuestro punto de entrega, previa coordinación.` |
| Horario de atención | Cuándo respondes los pedidos | `Lunes a sábado, de 9 a. m. a 7 p. m.` |
| Formas de pago | Todas las que aceptas | `Yape, Plin, transferencia o efectivo contra entrega.` |

- Aparece al final de la tienda, en un bloque **«Cómo comprar»** con los tres pasos (arma tu
  lista, envíanos el pedido, coordinamos la entrega), y en pequeño dentro de «Mi lista» y de la
  ficha de cada producto, que es donde surge la duda.
- **Lo que dejes vacío no se muestra.** Si no llenas ninguno, la tienda enseña solo los tres pasos.
- Es una línea por campo (160 letras como mucho). Publica para que se vea en la tienda.

En el mismo grupo está **Máximo de unidades por producto**: cuántas unidades de un mismo producto
(de cada tipo, si tiene varios) deja pedir la tienda de una vez. De fábrica son **20**. Si vendes por
mayor, súbelo (48, 100…); admite hasta 9999. El stock sigue mandando: la tienda nunca deja pedir más
de lo que hay, y el servidor aplica el mismo tope al registrar o cobrar un pedido.

**Dónde lo ve el cliente en «Mi lista».** El cajón tiene arriba los productos y abajo, siempre a la
vista, el total y los dos botones de pedir (WhatsApp y Yape, o el pago en línea si lo activaste). Lo
demás —estos datos de entrega, la cotización en PDF, copiar o vaciar la lista— está al final de los
productos, deslizando. Así el total y el botón de pedir caben en cualquier teléfono, escribas lo que
escribas aquí.

### La portada: titular y presentación

Lo primero que lee quien entra a la tienda es el titular grande y el texto que lo acompaña. Se
escriben en **Datos de la tienda → Portada**:

| Campo | Qué es | Ejemplo |
|---|---|---|
| Titular | El comienzo de la frase grande | `Todo para tu aseo,` |
| Final del titular, subrayado | Opcional. Va a continuación, en verde y subrayado a mano | `al por mayor` |
| Presentación | Qué vendes y cómo se pide, en una o dos frases | `Shampoo, jabones y afeitado de las marcas de siempre. Arma tu lista y pídela por WhatsApp.` |
| Título en Google y en la pestaña | Opcional; unos 55 caracteres | `Núa · Aseo al por mayor en Lima` |

- El diálogo trae el texto actual para que lo edites, y debajo del titular una vista previa de
  cómo se lee, con su parte subrayada.
- La **presentación** es también lo que Google muestra bajo el nombre de la tienda y lo que sale
  al compartir el enlace por WhatsApp. Si es larga, Google la corta hacia los 160 caracteres.
- El titular y la presentación no pueden quedar vacíos. El final subrayado sí: sin él, el titular
  va solo.
- Mientras no lo cambies, la tienda usa el texto con el que viene («Tu aseo de cada día, hecho con
  cuidado»), que habla de los productos de ejemplo. Cuando ya vendes productos tuyos, el panel te
  recuerda cambiarlo en «N cosas por revisar».
- Publica para que se vea en la tienda.

### Cobro automático con Mercado Pago (tarjeta y Yape)

La tienda trae listo el **pago en línea**: el cliente pulsa «Pagar en línea (tarjeta o Yape)», paga en
la página de Mercado Pago, vuelve a la tienda y esta **confirma el pago con Mercado Pago** antes de
decir «¡Pago aprobado!». Luego el cliente envía el pedido por WhatsApp con el número de operación.

Cómo funciona por dentro (Cloudflare Pages Functions, carpeta `functions/`):

- `POST /api/pago/crear` recibe solo productos, aromas y cantidades; **los precios y el stock los toma
  del catálogo publicado**, así que nadie puede pagar menos editando la página. Crea el cobro en
  Mercado Pago y devuelve su dirección de pago.
- `GET /api/pago/estado?id=…&ref=…` consulta el estado real del pago. Escribir `?pago=aprobado` en la
  dirección no sirve de nada: la tienda siempre pregunta aquí. El código del pedido y sus productos
  solo se entregan a quien presenta ese código (viene en la dirección con la que Mercado Pago
  devuelve al cliente): quien adivine un número de pago no ve qué compró otra persona.
- Cada persona puede abrir como mucho 30 cobros o pedidos por hora, para que nadie llene el
  registro ni la cuenta de Mercado Pago con pedidos falsos.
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
4. **Actívalo en la tienda:** en el panel, **Datos de la tienda** → marca «Mostrar Pagar en línea» →
   Aplicar → Publicar.
5. **Prueba con S/ 1:** crea un producto de prueba barato, págalo con tu Yape o tarjeta y revisa que
   llegue a tu cuenta de Mercado Pago. Luego bórralo.

Requisitos: el proyecto de Cloudflare Pages debe estar **conectado a GitHub** (las funciones no se
publican si subes la carpeta arrastrándola). Mercado Pago cobra una comisión por venta; revisa la
vigente en su web. Mercado Pago te avisa de cada venta en su app y por correo.

Para probar las funciones en tu computadora: crea un archivo `.dev.vars` con
`MP_ACCESS_TOKEN=TU_TOKEN_DE_PRUEBA` (está en `.gitignore`, nunca se sube) y ejecuta `npm run dev:pagos`.

### Google y buscadores (SEO)

La tienda está preparada para aparecer en Google con páginas propias para cada producto y categoría:

- **Páginas generadas en el servidor.** La portada (`/`), cada categoría (`/c/jabones`) y cada producto
  (`/p/jabon-de-cafe`) llegan con su título, descripción, enlace canónico, imagen para compartir y
  lo primero que se ve (barra de departamentos, escaparate y primera página de productos) ya
  escrito en el HTML (`functions/` y `server/store-page.js`). Google las entiende aunque no ejecute
  el JavaScript, y el cliente ve la tienda al instante: lo que escribe el servidor es idéntico a lo
  que luego dibuja la tienda, así que la página no «salta» al terminar de cargar (Google mide ese
  salto y lo penaliza).
- **Solo lo que la tienda muestra.** Un producto que la tienda descartaría (sin foto, con una
  categoría que ya no existe) tampoco tiene página ni aparece en el mapa del sitio, y un
  departamento sin productos no sale en el menú ni en el pie.
- **Datos estructurados (schema.org):** tienda (`OnlineStore`), producto con precio, disponibilidad,
  oferta y fecha de fin (`Product`/`Offer`), migas de pan (`BreadcrumbList`) y listas de productos.
  Las valoraciones de ejemplo **no** se envían: Google castiga las reseñas que no son reales.
- **Enlaces reales.** Las tarjetas enlazan a `/p/…` y el pie a cada categoría (`/c/…`): Google las
  recorre; para el cliente, un clic abre la ficha al instante sin recargar.
- **Mapa del sitio** (`/sitemap.xml`) con portada, categorías, productos y sus fotos, siempre al día.
- **Textos con la ciudad:** «Jabones y baño en Lima | Núa». Cada categoría tiene su entradilla con el
  número de productos, las subcategorías y el precio desde (`js/domain/seo-text.js`).

**Lo que conviene hacer una vez:**

1. **Dar de alta la tienda en Google Search Console** (ver abajo).
2. **Perfil de Empresa en Google** (Google Maps) con el enlace a la tienda: es lo que más ayuda en
   búsquedas locales como «jabones artesanales Lima».
3. Un **dominio propio** (p. ej. `nua.pe`) da más confianza que `pages.dev` (ver abajo).
4. Descripciones propias y fotos reales en cada producto: el texto único es lo que más posiciona.

#### Dar de alta la tienda en Google Search Console

Search Console es la herramienta gratuita de Google para ver qué páginas tuyas conoce, con qué
búsquedas te encuentran y si hay algún problema.

1. Entra a <https://search.google.com/search-console> con tu cuenta de Google y pulsa *Agregar
   propiedad*. Elige **Prefijo de la URL** y escribe la dirección de la tienda, completa:
   `https://nua-oficial.pages.dev/` (o tu dominio propio, si ya lo tienes).
2. En los métodos de verificación, abre **Etiqueta HTML** y copia la etiqueta entera.
3. En el panel: **Datos de la tienda** → *Google y dominio propio* → pégala en **Código de
   verificación de Google** (sirve la etiqueta entera o solo el código) → **Aplicar** → **Publicar
   en la tienda**.
4. Espera uno o dos minutos y, de vuelta en Search Console, pulsa **Verificar**.
5. En el menú *Sitemaps*, escribe `sitemap.xml` y pulsa **Enviar**. En unos días verás qué páginas
   indexó.

No borres el código después: Google lo vuelve a comprobar cada cierto tiempo. La etiqueta va solo
en la portada, que es donde Google la busca.

#### Poner un dominio propio

Hace falta comprar el dominio (en cualquier registrador) y conectarlo en Cloudflare. El programa
no necesita cambios: la tienda responde en cualquier dirección que Cloudflare le entregue.

1. En Cloudflare: *Workers & Pages* → el proyecto de la tienda → **Custom domains** → *Set up a
   domain* → escribe el dominio y sigue los pasos.
   - Para el dominio «pelado» (`nua.pe`), Cloudflare pide que el dominio use sus servidores de
     nombres; te indica cuáles poner en tu registrador.
   - Para un subdominio (`tienda.nua.pe`) basta con un registro CNAME que apunte a
     `nua-oficial.pages.dev`, en el proveedor donde tengas el dominio.
2. Espera a que Cloudflare lo marque como activo y comprueba que la tienda abre en el dominio nuevo.
3. En el panel: **Datos de la tienda** → *Google y dominio propio* → **Dirección principal de la
   tienda** → escribe el dominio (`https://nua.pe`) → **Aplicar** → **Publicar**. Desde ese momento
   las páginas, el mapa del sitio y `robots.txt` le dicen a Google que la dirección buena es esa,
   aunque alguien entre por la de `pages.dev`.
4. Añade el dominio nuevo como otra propiedad en Search Console (pasos de arriba) y envía su mapa.
5. Opcional: que `nua-oficial.pages.dev` lleve sola al dominio nuevo. Se hace en Cloudflare con
   *Bulk Redirects* (la guía oficial se llama «Redirecting \*.pages.dev to a Custom Domain»).

Ten en cuenta:

- **Escribe la dirección principal solo cuando el dominio ya funcione.** Si la pones mal, la
  tienda sigue abriendo, pero Google recibiría una dirección equivocada.
- Para el navegador, el dominio nuevo es **otro sitio**: en él, tus clientes empiezan con «Mi
  lista» vacía, y tú tendrás que pegar otra vez tu clave de GitHub en el panel.
- Si usas Mercado Pago, el cobro vuelve solo a la dirección desde la que se pagó; no hay que tocar nada.

### Cotización en PDF

En **Mi lista**, el botón **Cotización en PDF** genera una cotización lista para imprimir o enviar:
logo y datos de la tienda (razón social, RUC, dirección, WhatsApp, correo y web), datos del cliente,
tabla con cantidad, descripción, precio unitario e importe, **total en números y en letras**
(«SON: SESENTA Y SIETE CON 70/100 SOLES»), condiciones y número de página.

- El cliente puede escribir su nombre o razón social y su RUC o DNI; si los deja en blanco, la
  cotización trae líneas para llenarlos a mano. Se recuerdan en su navegador.
- **Descargar PDF**, **Abrir para imprimir** o, en el celular, **Compartir PDF** (por ejemplo, a WhatsApp).
- El número de la cotización es el mismo código del pedido (`NUA-…`): si luego envía la lista por
  WhatsApp, ya sabes de qué cotización habla.
- **Validez:** la que fijes en el panel → *Datos de la tienda* → «Cotización en PDF» (7 días por
  defecto). Si incluye un precio de oferta que vence antes, la cotización vale solo hasta ese día y
  lo dice en las condiciones.
- **Condiciones:** escríbelas en ese mismo lugar, una por línea (p. ej. «Precios incluyen IGV.»,
  plazos de entrega, formas de pago). Siempre se añade «Precios en soles (S/)».
- Los datos de la empresa salen de la sección «Libro de Reclamaciones» del mismo diálogo:
  complétalos para que la cotización muestre razón social, RUC y dirección.

El PDF se arma en el navegador del cliente, sin servidor y sin librerías: es texto vectorial (se
imprime nítido) y pesa unos pocos KB.

### Pedidos

Cada pedido queda registrado en la tienda con un **código** (`NUA-7K2Q9M`) que también va en el
mensaje de WhatsApp, así siempre sabes de qué pedido te hablan:

- **Un solo código por pedido.** La lista del cliente tiene un código, y es el mismo en el mensaje
  de WhatsApp, en el Yape, en la cotización y en el cobro de Mercado Pago. Si envía la lista por
  WhatsApp y luego la paga en línea, es **el mismo pedido**: pasa a Pagado, no aparece otro.
  Reenviar la misma lista dentro de las 24 horas siguientes no la duplica. Cuenta como pedido
  nuevo, con otro código, si cambia la lista, si la vacía y la vuelve a armar, o si la reenvía
  pasado ese día.
- **Por WhatsApp o Yape:** al pulsar «Enviar pedido por WhatsApp» o «Ya yapeé», la tienda registra el
  pedido como **Nuevo: confirmar pago**, con los precios del catálogo publicado (no los del
  navegador). Si primero la envió y luego yapeó, el pedido se anota como Yape con el nombre del
  pagador. Si la lista no cuadra con el catálogo de hoy (un producto que retiraste, más unidades
  de las que quedan), el pedido se anota igual, porque el mensaje ya te llegó, con el aviso
  **«Revísalo con el cliente»** y el motivo.
- **Con Mercado Pago:** al abrir el cobro queda **Esperando pago en línea**. Cuando el cliente
  paga, Mercado Pago avisa al servidor (*webhook*) y el servidor **consulta el pago a Mercado Pago**
  y lo compara con el pedido. Solo lo marca **Pagado** si es del mismo código y por el **monto
  exacto**. Si no cuadra (pagó menos, un reembolso, el pago de un pedido cancelado, otra moneda), lo
  deja en **Revisar el pago** con el motivo. Esto funciona aunque el cliente cierre la página y no vuelva.
- **Varios intentos de pago.** Si un intento se rechaza y el siguiente se aprueba, queda el
  aprobado aunque el aviso del rechazo llegue después. Si llegan **dos pagos aprobados** del mismo
  pedido, lo deja en Revisar con los dos números de operación: «Devuelve uno». Y si el cliente
  dijo que yapeó y además pagó en línea, el pedido muestra las dos cosas para que compruebes si
  llegaron ambos pagos.
- **Al volver de Mercado Pago**, la tienda comprueba que el pago sea del pedido que el cliente
  abrió y arma el mensaje de WhatsApp **con lo que se pagó**, no con la lista actual (que pudo
  cambiar). Si no coincide, se lo avisa y no ofrece vaciar la lista.

En el panel → **Pedidos**: filtros *Por atender* (nuevos, pagados por entregar y por revisar),
*Esperando pago*, *Entregados*, *Cancelados* y *Todos*. Cada pedido muestra sus productos, el total,
el pago (operación, monto y estado en Mercado Pago, o el nombre con que dijo yapear) y los botones
para pasarlo a **pagado**, **entregado** o **cancelado** (uno que está en Revisar también se puede
marcar entregado directamente, cuando ya lo aclaraste). El número rojo del botón son los que
esperan algo de ti.

**Importante:** un pago con Yape directo **no se puede confirmar solo**. Antes de pulsar «Marcar
pagado», revisa en tu app de Yape que entró el monto y el nombre. La captura sola no prueba el pago.

**Para activarlo:** basta la base de datos D1 de la sección siguiente (paso 2 del Libro de
Reclamaciones; es la misma). El aviso de Mercado Pago se configura solo en cada cobro; no hay que
tocar nada en Mercado Pago. Sin la base, la tienda funciona igual que antes, sin registro.

El stock se puede descontar solo con cada pedido: ver la sección siguiente.

**Copia en Excel.** Los pedidos viven en la base de datos de la tienda (Cloudflare): si esa base se
perdiera, se perderían con ella. En **Pedidos → Descargar copia en Excel** bajas un archivo
`pedidos-nua-AAAA-MM-DD.xlsx` con **todos** los pedidos registrados, aunque sean más de los 500 que
caben en la lista. Trae tres hojas:

- **Pedidos:** una fila por pedido, con código, fecha y hora de Lima, canal, estado, unidades, total,
  el nombre con el que dijo yapear, el pago en línea (estado, monto, operación, medio y cuándo se
  aprobó) y el aviso si no cuadraba.
- **Productos pedidos:** una fila por producto de cada pedido, con cantidad, precio e importe. Con
  ella sumas las ventas por producto o por mes (filtra por *Estado* para contar solo lo entregado).
- **Sobre esta copia:** de cuándo es y qué fechas abarca.

Conviene bajarla **una vez al mes** y guardarla donde guardas tus papeles del negocio. Lleva el
nombre con el que yapeó cada cliente: no la compartas, y borra las copias viejas cuando ya no te
hagan falta (la tienda borra ese nombre de sus pedidos a los dos años, como dice tu política de
privacidad). El archivo se arma en tu navegador: no se sube a ningún sitio.

Lo que escribió cada cliente va como texto, tal cual: aunque alguien ponga algo que empiece por «=»,
Excel no lo trata como una fórmula.

### Stock que se descuenta solo

En **Datos de la tienda → Stock automático**, marca **«Descontar el stock con cada pedido pagado o
entregado»**, guarda y publica. Desde ese momento:

- Cuando marcas un pedido como **pagado** o **entregado** (o Mercado Pago lo confirma solo), el
  panel **resta sus unidades** del catálogo. Si después lo **cancelas**, las **devuelve**.
- Cada pedido se descuenta **una sola vez**, aunque abras el panel en otra computadora o lo marques
  primero pagado y luego entregado.
- Cuenta solo los pedidos que llegan **desde que lo activas**: los anteriores no se tocan, porque
  ese stock ya lo llevabas a mano.
- El panel te avisa de lo que movió («Stock descontado: 2 unidades (NUA-7K2Q9M).») y cada pedido
  descontado muestra «Stock: ya descontado». Si un pedido pide más unidades de las que quedan,
  descuenta las que hay y te lo dice (el stock nunca queda en negativo).
- **Después de cada cambio, pulsa «Publicar en la tienda»**: el descuento se hace en el panel, y la
  tienda muestra el stock nuevo cuando publicas. Si un pago en línea se confirmó mientras el panel
  estaba cerrado, el descuento se aplica la próxima vez que lo abras.
- Un pedido en **«Revisar el pago»** no mueve stock hasta que lo resuelvas.

Para llevar la cuenta, el panel publica junto al catálogo un archivo, `data/stock-pedidos.json`, con
los pedidos ya descontados (guarda una huella de cada código, no el código ni datos del cliente).
**No lo borres ni lo sustituyas por una copia antigua**: si se pierde, los pedidos ya descontados
se volverían a descontar. Viaja en el mismo guardado que el catálogo, así que siempre van a la par.

Para dejar de usarlo, desmarca la casilla: el stock vuelve a ser manual y nada se deshace.

### Lo más pedido y repetir el último pedido

- **«Lo más pedido»** es una fila en la portada con los productos que más se han pedido en los
  últimos 90 días, contando solo pedidos **pagados o entregados**. El panel la calcula cada vez que
  lee los pedidos (al abrirlo y al abrir **Pedidos**) y viaja con el catálogo en la siguiente
  publicación. Aparece sola cuando hay al menos
  tres productos con dos pedidos o más cada uno y con stock; mientras no los haya, la tienda no
  muestra la fila (no se rellena con inventos).
- **«Repetir mi último pedido»**: quien ya te compró ve, en su lista vacía y al final de la tienda,
  un botón que vuelve a llenar la lista con lo de la última vez, avisando si algo ya no hay. Lo
  recuerda el navegador del cliente (hasta cinco pedidos); no se guarda nada en el servidor.

### Estadísticas

En el panel → **Estadísticas** (usa la misma clave de GitHub que Pedidos). Elige el periodo: 7 días,
30 días o 3 meses. Verás:

- **Visitas**, **fichas vistas**, **productos añadidos a la lista**, **visitas con pedido** y cuántas
  de cada 100 visitas terminan pidiendo.
- **Visitas por día** (o por semana en 3 meses). Pasa el ratón o toca una columna para ver su cifra;
  con el teclado, entra con Tab y recórrelas con las flechas. «Ver los datos en una tabla» las lista.
- **Camino hasta el pedido**: de las visitas, cuántas pusieron algo en su lista, cuántas la abrieron
  y cuántas enviaron el pedido. Donde más gente se cae es donde conviene mejorar.
- **Por dónde entran**: por la portada, por el enlace de un producto (los que compartes) o por una categoría.
- **Productos más vistos** y **más añadidos**. Un producto muy visto y poco añadido pide revisar su
  precio, su foto o su descripción.
- **Búsquedas sin resultado**: lo que la gente escribió en el buscador y la tienda no tiene. Es la
  mejor pista de qué productos añadir (o de con qué otras palabras nombrar los que ya tienes).
- **Fallos de la tienda**: errores del programa que le ocurrieron a algún cliente, con el archivo y
  la línea. Si alguno se repite, compártelo con quien mantiene la tienda.

Qué conviene saber:

- **Son contadores anónimos.** La tienda no usa cookies ni guarda quién visita, desde dónde ni con
  qué dirección: solo suma «uno más hoy» a cada cuenta. No hace falta aviso de cookies.
- **Una visita** es una pestaña que abre la tienda; recargar o seguir navegando no la cuenta de
  nuevo. La misma persona en dos días son dos visitas (no se la reconoce, a propósito).
- **No se cuentan** tus visitas desde el navegador donde usas el panel, ni los buscadores y otros
  robots, ni quien tiene activado «No rastrear». Desde tu celular, sin el panel, sí cuentas como
  cualquier cliente.
- Las cifras son **orientativas**: sirven para comparar semanas y productos, no para la contabilidad.
  Los pedidos de verdad están en **Pedidos**.
- Se empieza a contar desde que publicas esta versión de la tienda, y se conservan unos 13 meses.
- **Para activarlo** basta la base de datos D1 que ya usan los pedidos (paso 2 del Libro de
  Reclamaciones). Sin ella, el panel lo dice y la tienda funciona igual, sin contar.

### Libro de Reclamaciones

La Ley N.° 32495 obliga a las tiendas en línea a tener un **Libro de Reclamaciones virtual** con un
enlace **visible y permanente**. La tienda lo trae completo:

- **Enlace en el pie de todas las páginas** (con el ícono del libro y el aviso del Código de
  Protección al Consumidor) que lleva a `/libro-de-reclamaciones`.
- **La hoja de reclamación** con los campos del reglamento: datos del proveedor (razón social, RUC,
  dirección), del consumidor (y del padre o apoderado si es menor), del producto o servicio y el
  monto, tipo (reclamo o queja, con sus definiciones), detalle, pedido y cómo quiere la respuesta.
- **Número correlativo** (`000001-2026`), fecha y hora de Lima, y **fecha límite de respuesta**:
  15 días hábiles contados con los feriados nacionales de Perú (incluida Semana Santa).
- **Copia para el cliente:** al enviar ve su hoja y puede **imprimirla o guardarla en PDF**; además le
  llega **por correo**. A ti te llega un aviso con la hoja completa.
- **En el panel → Reclamos:** todas las hojas, las pendientes primero, con los días hábiles que quedan
  (en rojo si vence). Escribes la respuesta, se guarda en la hoja («Observaciones y acciones
  adoptadas por el proveedor») y se envía al cliente. El número rojo del botón son las pendientes.
- Protección contra spam: campo trampa y máximo 5 hojas por hora por persona.

La herramienta gratuita de Indecopi «Tu Libro de Reclamaciones»
(<https://consumidor.indecopi.gob.pe/tulibro>) genera el formato oficial de la hoja y el aviso, pero
no aloja el libro ni recibe reclamos: por eso la tienda tiene su propio formulario con esos mismos
campos. Si quieres, genera ahí el aviso para imprimirlo si algún día vendes en un local.

**Para activarlo (una vez):**

1. **Datos legales:** en el panel → *Datos de la tienda* → «Libro de Reclamaciones»: razón social (si
   vendes como persona natural con negocio, tu nombre completo como figura en el RUC), RUC,
   dirección del RUC y el correo donde quieres los avisos. *Aplicar* → *Publicar*.
2. **Base de datos (gratis):** en Cloudflare → *Storage & Databases* → **D1** → *Create database* →
   nombre `nua-tienda`. Luego *Workers & Pages* → proyecto **nua** → *Settings* → *Bindings* →
   *Add* → **D1 database** → nombre de variable `TIENDA_DB` y elige `nua-tienda`. Es la misma base
   para reclamos y pedidos; las tablas se crean solas.
3. **Correo (con tu Gmail):** activa la verificación en dos pasos en tu cuenta de Google y crea una
   **contraseña de aplicación** en <https://myaccount.google.com/apppasswords> (16 letras). En
   Cloudflare → *Settings* → *Variables and Secrets* añade, como **Secret**: `SMTP_USER` = tu Gmail
   y `SMTP_PASS` = la contraseña de aplicación. (Para otro proveedor: `SMTP_HOST` y `SMTP_PORT`,
   con TLS en el puerto 465.)
4. **Vuelve a desplegar** (por ejemplo, publicando desde el panel) y prueba enviando una hoja tuya.
   En *Reclamos* aparece y puedes responderla.

Mientras falte el paso 2, la página del libro avisa que aún no está activa y sugiere escribir por
WhatsApp; el panel también te lo recuerda. Sin el paso 3, las hojas se registran igual y el cliente
puede imprimir su copia, pero no salen correos. Responder en el plazo es obligación tuya: si no
respondes en 15 días hábiles, Indecopi puede multar aunque el reclamo no tuviera razón.

**Copia en Excel.** El reglamento te obliga a **conservar las hojas al menos dos años** y a mostrarlas
si el Indecopi las pide. En **Reclamos → Descargar copia en Excel** bajas `reclamos-nua-AAAA-MM-DD.xlsx`
con todas las hojas: número, fecha, datos del consumidor, lo reclamado, el pedido, cuándo vence, y tu
respuesta con su fecha. Bájala cada vez que respondas una hoja, o al menos una vez al mes, y guárdala
en un lugar seguro: lleva **datos personales** (documento, domicilio, teléfono y correo), así que no
la compartas ni la subas a ningún sitio.

Para probar en tu computadora: `npm run dev:pagos -- --d1 TIENDA_DB=tienda-local`, con
`SMTP_USER` y `SMTP_PASS` en `.dev.vars`.

### Política de privacidad

La tienda trae una página de **política de privacidad** en `/privacidad`, enlazada desde el pie de
todas las páginas, desde «Mi lista» (donde el cliente envía su pedido) y desde el Libro de
Reclamaciones (donde escribe sus datos). Con ella la tienda cumple el *deber de informar* de la
Ley N.° 29733, de Protección de Datos Personales, y de su reglamento (Decreto Supremo
N.° 016-2024-JUS, vigente desde marzo de 2025).

**Qué dice.** Describe lo que la tienda hace de verdad con los datos:

- Se puede mirar todo sin dejar ningún dato.
- De un **pedido** queda lo que se pidió, el total y, si se pagó con Yape, el nombre con el que el
  cliente dijo que yapeaba. De un pago en línea, lo que informa Mercado Pago (nunca la tarjeta).
- Del **Libro de Reclamaciones**, lo que exige su reglamento: nombre, documento, domicilio,
  teléfono, correo y el reclamo.
- Las **estadísticas** son cuentas anónimas, sin cookies.
- Lo demás (la lista, los favoritos, el nombre para la cotización) se queda en el navegador del cliente.
- Quién más interviene: Cloudflare, Google (el correo), WhatsApp, Yape y, si está activado,
  Mercado Pago. Si el cobro en línea está apagado, la página no menciona a Mercado Pago.
- Cuánto se guarda cada cosa y cómo pedir que se corrija o se borre.

**Lo que el programa hace solo para cumplirla:**

- La *huella contra abusos* (un código calculado con la IP y la fecha, que sirve para frenar
  envíos en masa) se borra a los dos días. La IP nunca se guarda.
- El nombre del Yape se borra de cada pedido a los dos años.
- Las cuentas de visitas se borran pasados unos trece meses.

**Lo que te toca a ti:**

1. **Completa «Datos del negocio»** en *Datos de la tienda* (razón social, RUC, dirección y
   correo). La política y el Libro los muestran; sin ellos, la página no dice quién responde por
   los datos, que es lo primero que exige la ley. El panel te lo recuerda en «cosas por revisar».
2. **Inscribe tu banco de datos** (clientes y reclamos) en el Registro Nacional de Protección de
   Datos Personales. Es un trámite en línea y gratuito ante la Autoridad Nacional de Protección de
   Datos Personales (<https://www.gob.pe/institucion/anpd>).
3. **Atiende los pedidos de tus clientes** sobre sus datos (ver, corregir, borrar) dentro de los
   plazos de la ley. Las hojas de reclamación no se pueden borrar antes de dos años: su
   reglamento obliga a conservarlas.
4. **Mantén el texto al día.** Si empiezas a usar los datos para algo más (por ejemplo, enviar
   promociones por WhatsApp), la política debe decirlo antes y, para publicidad, necesitas el
   permiso de cada persona. El texto está en `privacidad.html`.

Para **borrar los datos de un cliente** que te lo pida: sus pedidos y hojas están en la base D1
de tu cuenta de Cloudflare (*Storage & Databases* → *D1* → la base de la tienda → *Console*). Un
pedido se borra con `DELETE FROM pedidos WHERE reference = 'NUA-XXXXXX';`. Hazlo con cuidado: no
se puede deshacer. Los mensajes de WhatsApp y los correos los borras en esas aplicaciones.

Esta página es una descripción fiel de lo que hace el programa, redactada con la estructura que
pide la ley, pero **no sustituye la revisión de un abogado**. Si tu negocio crece o cambia la
forma de usar los datos, haz que la revise uno.

### Sin conexión y actualizaciones de la tienda

- **Sin internet**, quien ya visitó la tienda puede seguir viendo el catálogo guardado y armar su
  lista. También se abren los enlaces de productos y categorías que no había visitado (salen del
  catálogo guardado). Una página que no está guardada muestra un aviso de «Sin conexión» con un
  botón al catálogo. Los precios y el stock se actualizan en cuanto vuelve la conexión.
- **Cuando se publica una versión nueva del código** (no del catálogo: eso es cuando se cambia la
  programación de la tienda), la tienda que alguien tenga abierta se recarga sola una vez para
  pasar a la versión nueva. No lo hace si la persona tiene abierta una ficha, su lista o el
  resultado de un pago, o si está escribiendo: en ese caso la versión nueva llega en su siguiente visita.
- **El panel, tras una versión nueva del programa:** la primera vez que lo abras puede tardar un
  par de segundos más y **recargarse solo una vez**; es normal (pasa a usar la versión nueva
  entera). No se recarga si tienes cambios sin publicar. Si alguna vez se queda en «Cargando…»,
  recarga la página.

### Subir una versión nueva del programa sin perder productos

Tus productos son **datos**, no programa, y viven en tres sitios del repositorio:

- `data/catalogo.json`: la lista de productos, con sus precios y categorías. **Un solo archivo.**
- `assets/productos/`: las fotos.
- `data/tienda.json`: los datos de la tienda (WhatsApp, Yape, razón social, cómo comprar, el
  texto de la portada, el código de Google y tu dominio propio).
- `data/stock-pedidos.json`: los pedidos que ya se descontaron del stock (solo existe si usas el
  stock automático).

El panel los publica **directo en GitHub**. La carpeta de la tienda que tienes en tu computadora no
se entera: se queda con el catálogo antiguo. Si después subes esa carpeta (por ejemplo, tras
descomprimir una versión nueva del programa), tu `catalogo.json` antiguo **sustituye** al de GitHub
y los productos que añadiste desde el panel desaparecen de la tienda.

Para que no pase, siempre en este orden:

1. **Trae lo último de GitHub antes de tocar la carpeta.** En GitPush Studio: «⬇⬆ Traer cambios»,
   modo «Combinar» (con Git: `git pull`). Tu carpeta recibe el catálogo y las fotos del panel.
2. **Descomprime la versión nueva encima.** No reemplaces `data/catalogo.json`, `data/tienda.json`,
   `data/stock-pedidos.json` ni `assets/productos/` con los de un ZIP: los buenos son los que
   acabas de traer. (El ZIP de una versión nueva del programa no los trae, justamente por eso.)
3. **Publica y mira la vista previa antes de confirmar:**
   - En **«Modificados» no deben aparecer** `data/catalogo.json`, `data/tienda.json` ni
     `data/stock-pedidos.json`. Si aparecen, tu carpeta tiene una copia antigua: pulsa
     **«No actualizar»** en ellos (GitHub se queda con la suya), publica y vuelve a hacer el paso 1.
   - En **«Se borrarán»** no debería haber fotos de `assets/productos/`. Si las hay, pulsa
     **«Mantener todos»**.
4. No publiques desde el panel entre el paso 1 y el 3. Si lo hiciste, repite el paso 1.

**«Mantener todos» por sí solo no basta.** Solo salva lo que se iba a *borrar* (las fotos). El
catálogo no se borra: se *sustituye* por la copia antigua de tu carpeta, y eso sale en «Modificados»,
no en «Se borrarán». El resultado serían fotos guardadas de productos que ya no están en la tienda.

Si alguna vez se pierden productos, no se borraron del todo: siguen en el historial de GitHub
(*Commits* → el commit «Panel: actualiza el catálogo…» → *Browse files*). Desde ahí se recupera
`data/catalogo.json`.

**Archivos de versiones anteriores.** Descomprimir encima sustituye y añade archivos, pero no borra
los que la versión nueva ya no trae: se quedan en el repositorio sin que nada los use. El panel los
retira solo la siguiente vez que publicas (el aviso dice «Se retiraron N archivos antiguos del
programa»). No se pierde nada: siguen en el historial de GitHub. Después, al «Traer cambios»,
desaparecen también de tu carpeta.

### Comprobación automática en GitHub (opcional)

El programa trae una **comprobación automática**: cada vez que cambia el programa en GitHub, un equipo
de GitHub revisa por su cuenta que todo siga en pie y te avisa si algo se rompió. **No publica ni
cambia nada**: solo mira. En un repositorio público, como el de la tienda, GitHub no cobra por ello.

Revisa cinco cosas, en un par de minutos:

1. Que no queden archivos de versiones anteriores.
2. Los **tipos** de todo el código de la tienda, el panel y el servidor.
3. Las **pruebas** (precios, lista, pedidos, panel, Excel, PDF…). Una de ellas recorre tu catálogo publicado
   y comprueba que el cobro en línea pediría por cada producto lo mismo que enseña la tienda.
4. Que las listas de módulos que el navegador pide por adelantado estén al día.
5. La **tienda y el panel abiertos en un navegador de verdad** (Chrome), con un catálogo de muestra:
   que arrancan sin errores, que se puede armar una lista y que «Mi lista» cabe en un teléfono pequeño.

**Viene apagada.** El archivo que la activa debe estar en la carpeta `.github/workflows/`, y GitHub
rechaza una subida entera si la clave con la que subes no tiene permiso para tocar esa carpeta. Para
no arriesgar tus subidas, el programa lo trae guardado en `tools/ci/pruebas.yml`, donde no hace nada.

**Para activarla (una vez, desde la web de GitHub):**

1. Sube esta versión como siempre y **publica una vez desde el panel**, para que retire los archivos
   de versiones anteriores (ver más arriba). Si no, la primera comprobación fallará por ellos.
2. En GitHub, abre el archivo `tools/ci/pruebas.yml` y pulsa el botón de copiar (**Copy raw file**), arriba a la
   derecha del texto.
3. Abre <https://github.com/JoelPasapera/Nua/new/main?filename=.github/workflows/pruebas.yml>, pega
   lo copiado y pulsa **Commit changes**.
4. En la pestaña **Actions** verás la primera comprobación. Si todo va bien, termina con un ✓ verde.

**Qué verás después:**

- Junto a cada cambio del programa, un ✓ verde o una ✗ roja. Si falla, GitHub te envía un correo.
  Abre el enlace del correo: dice qué paso falló y por qué.
- **La tienda sigue funcionando aunque la comprobación falle.** Cloudflare publica igual; la ✗ es un
  aviso para revisar, no un bloqueo.
- Publicar el catálogo desde el panel **no** la lanza (no cambia el programa). También puedes lanzarla
  a mano: *Actions* → *Pruebas* → *Run workflow*.
- Con la comprobación activada, sigue haciendo **«Traer cambios» antes de subir** una versión nueva:
  así tu carpeta tiene el archivo de la comprobación y GitPush Studio no intenta borrarlo. Si en la
  vista previa aparece `.github/workflows/pruebas.yml` en «Se borrarán», pulsa «Mantener».
- Para apagarla, borra `.github/workflows/pruebas.yml` desde la web de GitHub.

**En tu computadora (opcional).** Con Node 22 y Chrome instalados, `npm run comprobar` hace lo mismo.
`npm test` pasa solo las pruebas, y `npm run test:navegador`, solo las del navegador. Las pruebas que
contrastan los archivos generados con herramientas externas (`openpyxl`, `pypdf`, `qpdf`, `git`) se
saltan solas, diciéndolo, si en tu equipo falta alguna.

### Otras formas de guardar (sin GitHub)

En el menú **Otras formas de guardar**:

- **Guardar en una carpeta** (Chrome o Edge): escribe en la carpeta de la tienda de tu computadora,
  útil si trabajas con el repositorio clonado o en local (`npm start` → http://localhost:8080/admin.html).
- **Descargar ZIP:** descomprímelo dentro de la carpeta de la tienda y acepta reemplazar los archivos.

### Seguridad

- Cualquiera que conozca la dirección puede abrir el panel, pero sin una clave no puede publicar
  nada. La clave nunca se sube al repositorio: vive solo en el navegador de quien publica.
- **Pedidos y reclamos:** para verlos, el panel envía esa misma clave a `/api/reclamos` de la propia tienda,
  que solo le pregunta a GitHub si puede escribir en el repositorio. No se guarda en ningún sitio.
  Los datos de los clientes (DNI, domicilio, correo) quedan en la base D1 de tu cuenta de
  Cloudflare y solo se ven desde el panel con una clave válida. Qué se guarda y cuánto tiempo
  está en «Política de privacidad».
- **Copias en Excel de pedidos y reclamos:** se arman en tu navegador con lo que el servidor le
  entrega al panel y se descargan a tu equipo; no pasan por ningún otro sitio. Desde ese momento
  son un archivo más con datos personales: guárdalas donde solo tú las abras, no las mandes por
  chat ni las dejes en una computadora compartida, y borra las que ya no necesites.
- **Estadísticas:** no guardan datos de nadie (ni dirección, ni cookie, ni identificador), solo
  cuentas por día. El informe se entrega, como los pedidos, solo con una clave válida.
- La tienda y el panel tienen una política de seguridad (`_headers`): el navegador solo ejecuta
  scripts del propio sitio y solo se conecta con el propio servidor y con GitHub. Aunque se colara
  un script, no podría enviar la clave a ningún otro sitio.
- **Colaboradores:** invítalos a Nua en *Settings → Collaborators*. Cada uno acepta la invitación
  y pega **su propia** clave clásica (ver «Tu clave de GitHub»); nunca compartas la tuya. Para quitarle el acceso a alguien, sácalo de los colaboradores.
- Buenas costumbres: claves con vencimiento (90 días), pulsar «Quitar clave» en computadoras
  ajenas, pocas extensiones en el navegador donde publicas, y revisar los cambios a
  `data/tienda.json`, `functions/` y `server/` que no hayas hecho tú.
- Si sospechas que robaron una clave: bórrala en GitHub, revierte el commit sospechoso y cambia
  la clave de Mercado Pago (en su panel y en Cloudflare).

## Marca

- Logotipo vectorial, trazado del original (`assets/img/logo-original.jpg`): `logo-nua.svg` completo, `logo-hoja.svg` (solo las hojas) y `logo-palabra.svg` (solo «NÚA»). `logo-nua.png` es una versión de 2000 px con fondo transparente para redes o impresión.
- Íconos de la app y de la pestaña generados a partir del mismo dibujo, sobre azul noche.
- Colores, tipografía y contraste: ver [`DESIGN.md`](../DESIGN.md).

## Catálogo: productos de aseo e imágenes

Núa es una tienda de **aseo personal con marca propia**. Todo el catálogo está dentro del proyecto:

```
data/catalogo.json          categorías (árbol) y 38 productos
assets/productos/<slug>/    una foto por variante (aroma, color) y una de grupo o de detalle,
                            cada una en WebP: 800 px, miniatura de 480 px («-min») y,
                            si la foto da para ello, 1600 px para ampliar («-max»)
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

