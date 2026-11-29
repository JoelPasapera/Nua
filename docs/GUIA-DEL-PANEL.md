# Guía del panel de Núa

Cómo manejar la tienda día a día desde el panel (`/admin`): productos, fotos, precios, ofertas,
Excel, catálogo PDF, WhatsApp, Yape y cobro en línea. Para la parte técnica, ver el
[README](../README.md).

## Panel de productos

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
5. **Generate token**, cópialo y pégalo en el panel. El repositorio es fijo (`JoelPasapera/Nua`):
   el panel solo pide la clave.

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

### Ofertas con fecha de fin

En la ficha de un producto, al llenar el **precio anterior** aparece **«La oferta termina»**. Pasado
ese día (hora de Lima), la oferta se quita sola: la tienda, el cobro en línea y los enlaces para
compartir vuelven al precio normal a la vez, sin que tengas que publicar nada. Mientras dura, la
ficha muestra «Oferta hasta el domingo 6 de diciembre».

### Precios en bloque

**Precios en bloque** cambia muchos productos a la vez, por departamento o subcategoría (o todos):

- **Subir o bajar** un porcentaje o un monto en soles (si un producto está en oferta, se mueve su
  precio normal y se conserva el mismo descuento).
- **Poner en oferta** con un % de descuento y, si quieres, fecha de fin (propone el próximo domingo).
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

- Cualquiera que conozca la dirección puede abrir el panel, pero sin una clave no puede publicar
  nada. La clave nunca se sube al repositorio: vive solo en el navegador de quien publica.
- La tienda y el panel tienen una política de seguridad (`_headers`): el navegador solo ejecuta
  scripts del propio sitio y solo se conecta con el propio servidor y con GitHub. Aunque se colara
  un script, no podría enviar la clave a ningún otro sitio.
- **Colaboradores:** invítalos a Nua en *Settings → Collaborators*. Cada uno pega **su propia**
  clave; nunca compartas la tuya. Para quitarle el acceso a alguien, sácalo de los colaboradores.
- Buenas costumbres: claves con vencimiento (90 días), pulsar «Desconectar» en computadoras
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

