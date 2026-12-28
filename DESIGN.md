# Nua: dirección visual

## Encargo

- **De qué trata:** tienda virtual de aseo personal con marca propia (Núa): jabones, shampoo,
  desodorantes, cremas, afeitado, toallas e higiene bucal.
- **Para quién:** personas en Lima y provincias que reponen su aseo de cada mes y buscan algo más
  natural que el supermercado; también quien busca un regalo (packs).
- **Trabajo principal:** que la persona encuentre su producto y su aroma en segundos, arme su lista
  con cantidades y la envíe por WhatsApp, pagándola antes con Yape si quiere. Sin envíos, cupones ni cuentas.

## Paleta (oklch), tomada del logotipo

El logotipo (`assets/img/logo-hoja.svg`, trazado en vectores del original `assets/img/logo-original.jpg`)
es una hoja verde dentro de un arco, sobre azul noche. La paleta sale de ahí.

| Rol | Claro | Oscuro |
|---|---|---|
| `--color-bg` | `oklch(0.975 0.008 140)` papel con matiz verde | `oklch(0.19 0.04 265)` azul noche del logotipo |
| `--color-surface` | `oklch(0.996 0.003 140)` | `oklch(0.235 0.045 265)` |
| `--color-text` | `oklch(0.25 0.03 265)` | `oklch(0.95 0.01 140)` |
| `--color-accent` | `oklch(0.47 0.13 145)` verde hoja oscuro | `oklch(0.8 0.17 135)` verde hoja claro |
| `--color-margin` | `oklch(0.72 0.18 132)` lima (solo decorativo) | `oklch(0.76 0.19 132)` |
| `--color-sale` | `oklch(0.56 0.19 25)` rojo (rebajas, errores, favoritos) | `oklch(0.72 0.16 25)` |

Contraste WCAG (calculado, claro / oscuro): texto 14,9 / 16,0 · secundario 6,2 / 8,9 ·
acento sobre superficie 6,4 / 9,4 · texto de botón 6,3 / 10,2 · rebaja 5,1 / 6,3. Todos cumplen AA.

El nombre se escribe **Núa**, con tilde como en el logotipo; en la cabecera va en mayúsculas
(«NÚA») con degradado verde.

## Tipografía

- **Bricolage Grotesque** (variable, 400–800): titulares y nombres de producto. Trazos con
  carácter, cercanos a la rotulación de un mercado, sin caer en la serif "editorial".
- **Space Mono** (400/700): precios, contadores y etiquetas. Evoca la etiqueta de precio impresa.
- Cuerpo: `system-ui` para no cargar una tercera familia.
- Escala 1,2 → 1,25 (interfaz densa de catálogo).

## Composición

Una hoja de pedido: fondo cuadriculado y una **línea verde lima de margen** vertical que recorre el
catálogo; los filtros viven a la izquierda del margen. Bajo la cabecera, una barra de departamentos
con pestañas en forma de píldora da acceso directo a cada sección.

```
┌──────────────────────────────────────────────────────────┐
│ 🛍 Nua         [ buscar en el catálogo…      ]   ♡  ◐  🛒 3 │
│ Todo Tecnología Hogar Moda Belleza Deportes … Ofertas    │
├───────────────┬┬─────────────────────────────────────────┤
│ Categorías ▸  ││ 69 productos        Ordenar ▾   ▦ ☰     │
│ Marca         ││ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐         │
│ Precio        ││ │ img │ │ img │ │ img │ │ img │         │
│ Valoración    ││ └─────┘ └─────┘ └─────┘ └─────┘         │
│ Solo en stock ││               ‹ 1 2 3 ›                 │
└───────────────┴┴─────────────────────────────────────────┘
                 ↑ margen rojo
```

Alineación a la izquierda; rejilla de catálogo con `auto-fill` y consultas de contenedor en la tarjeta.

- **En el teléfono, dos columnas.** Caben el doble de productos por pantalla y se compara sin
  tanto deslizar; la tarjeta estrecha recoloca su precio y su botón (consulta de contenedor en
  `css/components/product-card.css`).
- **El pie de la tarjeta es un renglón**: el precio a la izquierda y el botón a la derecha, apoyados
  en la misma línea (`align-items: last baseline`), pase lo que pase encima. Lo que solo tienen
  algunos productos —el precio de antes, tachado; el «Desde»; el precio por mayor— va **por
  encima** de ese renglón, así el botón queda a la misma altura y a la misma distancia del borde en
  toda la fila. Si el renglón no cabe (tarjeta muy estrecha o precio de muchas cifras), el botón
  baja entero y ocupa el ancho; nunca se parte un precio en dos líneas para hacerle sitio.
- **«Lo más pedido»**: una fila que se desliza de lado, sobre el escaparate de la portada, con los
  productos que más se han pedido de verdad. Solo aparece cuando hay pedidos suficientes; no se
  rellena con suposiciones.
- **«Cómo comprar»**: las instrucciones al pie de la hoja de pedido. Tres pasos numerados (aquí sí
  son una secuencia) y, a su lado, la zona de entrega, el horario y las formas de pago que el dueño
  escribe en el panel. Los mismos datos, en pequeño, acompañan a «Mi lista» y a la ficha.
- **Foto a pantalla completa**: tocar la foto de la ficha la abre sola, sobre fondo oscuro, para
  ampliarla con dos dedos, la rueda o un doble toque. Es el único sitio donde la foto sale de la
  hoja: ahí lo que importa es leer la etiqueta.

## Fotos de producto: dos tratamientos

El recuadro de la foto es **cuadrado (1:1)**. Medida recomendada: **1600 × 1600 px o más** (mínimo
800 × 800). El panel guarda tres versiones: 480 px para las tarjetas (nítida en la pantalla de un
teléfono, que triplica los píxeles), 800 px para la ficha y, si la foto da para ello, 1600 px para
ampliarla. La tienda mira el borde de cada foto y elige sola:

| La foto… | Tratamiento | Se ve así |
|---|---|---|
| tiene **fondo transparente** (recorte, render) | **Recorte**: descansa sobre el papel cuadriculado, con aire alrededor | el objeto «apoyado» en la hoja de pedido |
| tiene **fondo propio** (afiche, foto de estudio sobre blanco, foto de ambiente) | **A sangre**: ocupa todo el recuadro, de borde a borde | el recuadro *es* la foto |

Reglas del tratamiento a sangre:

- **Nunca se recorta.** Un afiche trae texto; cortarlo es peor que cualquier banda.
- Si la foto no es cuadrada, el espacio que sobra se pinta con la **prolongación de sus propios
  bordes** (suavizada): el blanco de estudio sigue hasta el borde del recuadro y el fondo de un
  afiche continúa. No aparece papel cuadriculado alrededor ni un color plano que no case.
- Una foto cuadrada llena el recuadro exacto: es lo ideal para un afiche.
- Vale lo mismo en la tarjeta, la ficha, «Mi lista», los relacionados, la tarjeta para WhatsApp,
  el catálogo en PDF y el panel (la foto se ve al subirla como la verá el cliente): una foto se ve
  igual en todas partes.
- En los sitios diminutos (sugerencias del buscador, collage del escaparate) la foto con fondo se
  muestra como una **estampa**: cuadrada, entera, con sus bordes prolongados, borde fino y esquinas
  suaves. En el collage las estampas no se solapan (taparían parte de la foto): caben tres en fila.
- **Nada se mueve al cargar.** El recuadro y la caja de la foto miden siempre lo mismo; pasar de un
  tratamiento a otro solo cambia el relleno de la foto (`css/components/photo-frame.css`). Así la
  tienda decide el tratamiento cuando la foto llega, sin que la página dé saltos (CLS 0).
- **A sangre desde el primer pintado.** El panel guarda en el nombre del archivo si la foto trae
  fondo (`k3x9.fondo.webp`, `js/domain/photo-name.js`). El servidor y la tienda lo leen y escriben
  la foto ya ocupando su recuadro, antes de que cargue el JavaScript: no se ve primero «pequeña
  sobre el papel» y luego grande. Una foto sin la marca (subida antes, o copiada a mano) se
  reconoce igual al cargar, mirando su borde; la marca solo adelanta la decisión.
- El panel no rechaza ninguna foto: al subirla **aconseja** si quedará borrosa (menos de 800 px) o
  si, por no ser cuadrada, el recuadro se completará con su fondo.

```
 recorte (PNG transparente)      a sangre, cuadrada           a sangre, apaisada
┌───────────────────────┐      ┌───────────────────────┐    ┌───────────────────────┐
│ · · · · · · · · · · · │      │███████████████████████│    │▒▒▒▒▒ borde prolongado ▒│
│ · ·   ┌───────┐   · · │      │███████████████████████│    │███████████████████████│
│ · ·   │ frasco│   · · │      │██████  AFICHE  ███████│    │██████  AFICHE  ███████│
│ · ·   └───────┘   · · │      │███████████████████████│    │███████████████████████│
│ · · · · · · · · · · · │      │███████████████████████│    │▒▒▒▒▒ borde prolongado ▒│
└───────────────────────┘      └───────────────────────┘    └───────────────────────┘
```

## Principios

1. **El elemento memorable:** la hoja de pedido cuadriculada con su margen lima. Los productos con
   fondo transparente (los renders 3D propios, con la misma luz de estudio) se apoyan sobre un
   recorte de ese papel; cada aroma enseña su frasco, de su color, en su fila de la ficha. Las
   fotos con fondo propio ocupan su recuadro entero, como una estampa pegada en la hoja.
2. La hoja cuadriculada es el lienzo; todo lo demás (tarjetas, botones) es sobrio: borde fino, sin sombras.
3. El rojo se gasta solo en el margen y en las rebajas; el azul tinta marca lo accionable.

## El titular de la portada

- El titular («Tu aseo de cada día, *hecho con cuidado*») ya no está escrito en el código: lo
  escribe la tienda en sus datos, en dos partes. La segunda es la que lleva el color del acento y
  el **subrayado a mano**, que sigue siendo el mismo trazo (js/lib/icons.js) y se estira a lo ancho
  de la frase, sea la que sea.
- La frase subrayada es corta (24 caracteres como mucho): tiene que caber en una línea sobre su
  trazo. Sin frase, el titular va solo; nunca un trazo bajo nada.
- En el panel, la vista previa imita el subrayado con una línea ondulada del mismo verde: basta
  para entender qué parte va marcada, sin copiar el dibujo.

## Ficha de un producto con variantes

- **Una fila por variante**, con su foto (3,25 rem), su nombre y su cantidad, que empieza en cero.
  El cliente que compra para revender pide varios tipos a la vez (3 de uno, 6 de otro): con
  «elegir uno, bajar hasta el botón, añadir y volver a subir» el botón quedaba a más de dos
  pantallas en el celular, y había que repetirlo por cada tipo.
- **El botón que añade va en una barra fija al pie** y dice lo que va a pasar: «Añadir 17 unidades
  · S/ 289.00». Sin cantidades marcadas está desactivado y lo dice («Elige las cantidades»).
- **La fila con unidades se tiñe y gana un filete del acento**: se ve de un vistazo qué se lleva.
  Lo que ya está en «Mi lista» se anota en su fila («En tu lista: 3»).
- **La galería no repite las fotos de las variantes**: enseña la principal y las compartidas. La de
  cada variante se abre desde su fila, a pantalla completa y con su nombre, y desde ahí se recorren
  todas.
- Una variante agotada se queda en la lista: quien la busca sabe que existe. Su foto va en gris y,
  donde iría la cantidad, una etiqueta llena que dice **AGOTADO** en la letra monoespaciada de los
  datos, del tamaño del texto: se lee al pasar, sin tener que probar a sumar. La misma etiqueta la
  ve el dueño en el panel al marcarla, para que sepa cómo queda sin abrir la tienda.
- Con precios distintos, el precio de cada variante va en su fila y el del producto se anuncia
  como «Desde S/ …» (el «Desde» en gris y más pequeño: acompaña, no compite).

## Pestañas de la marca (de una línea a otra sin cerrar la ficha)

Quien compra una marca suele llevar varias de sus líneas: el shampoo y su acondicionador. Buscarlas
una por una era cerrar la ficha, escribir y volver a abrir.

- **Pestañas de archivador en el borde superior de la ficha**: el nombre de la marca y, a su lado,
  una pestaña por producto suyo («Shampoo · Acondicionador · Crema de peinar»). La abierta se funde
  con la hoja y lleva un filete del acento arriba; las demás esperan detrás, en gris, y se tiñen al
  acercar el cursor. Es el mismo objeto que el separador de un archivador: no hubo que inventar un
  control nuevo.
- **El rótulo es el nombre sin la marca**: «Savital Shampoo» → «Shampoo». La marca ya está dicha
  una vez, a la izquierda.
- Cambiar de pestaña **cambia la ficha en su sitio**: la dirección pasa a la del otro producto (se
  puede compartir y el botón «atrás» vuelve), y el foco se queda en la pestaña para seguir con el
  teclado.
- En el teléfono la fila se desliza de lado, con una sombra en el borde donde hay más, y la marca
  sube a su propio renglón. Nunca ensancha la ficha ni se mete bajo el botón de cerrar.
- La marca es un botón: lleva al catálogo de esa marca, que se titula con su nombre.
- Sin configuración: salen solas cuando dos productos comparten marca. Con más de ocho, ocho y un
  «Ver los N».

## Catálogo en PDF: un producto con sus tipos

- **Una fila por producto con tipos**: su tarjeta de siempre a la izquierda (foto de todos juntos,
  nombre, «14 tipos», precio) y, a la derecha, una celda por tipo con su foto cuadrada y su nombre.
  Se lee como la ficha de la tienda: primero el producto, luego sus tipos.
- **El tamaño de las celdas depende de cuántas son**: hasta tres, sus fotos miden lo que la de la
  tarjeta y la fila parece una sola tira; con más, encogen hasta cinco por fila (tres en las
  imágenes para estados, que se ven en un teléfono).
- **Una familia no se parte** si cabe en una página; se pasa entera a la siguiente. Si no cabe en
  ninguna, empieza donde entre al menos la mitad de lo que cabría en una página nueva y continúa con
  su nombre, «(continuación)» y su precio: cada página se tiene que entender sola, porque en un
  estado de WhatsApp se ve sin la anterior.
- El nombre del tipo va en letra pequeña y sin precio (salvo que los tipos cuesten distinto): así
  no se confunde con un producto, que lleva nombre grande y precio.

## Precio por mayor

- **Se anuncia donde se decide cuánto llevar**, con la misma frase en todas partes. La tarjeta dice
  solo el primer escalón, en la letra monoespaciada de los datos («6 o más: S/ 16.00 c/u»); la
  ficha los enseña todos en una tabla corta y marca el que ya se alcanzó; «Mi lista» pone el precio
  rebajado en el verde del acento, con el normal tachado al lado.
- **Lo que falta se dice en unidades, no en soles**: «Con 2 unidades más, cada una te sale a
  S/ 16.00». Es la cuenta que hace quien compra para revender.
- En «Mi lista» los avisos van en un recuadro de **borde punteado** bajo las líneas, tres como
  mucho: más distraen de enviar el pedido. Punteado, como una nota al margen de la hoja, no como
  otra tarjeta.
- En el catálogo en PDF va como una etiqueta verde al pie de la foto, pareja de la roja del
  descuento que va arriba.

## «Mi lista»: un pie corto y lo demás tras los productos

- El cajón tiene tres franjas: cabecera, productos (se desplazan) y un **pie fijo que solo lleva
  lo necesario para pedir**: el total, los dos botones principales (WhatsApp y Yape, o el pago en
  línea si la tienda lo activó) y la línea de privacidad.
- Todo lo demás —el texto de ayuda, los datos de entrega que escribe la tienda, «Cotización en
  PDF», copiar la lista o su enlace, compartir, vaciar— va **al final de los productos**, dentro de
  lo que se desplaza. Antes vivía en el pie, y el pie crecía con cada dato que la tienda escribía:
  en un teléfono de 640 px de alto llegaba a dejar los productos sin sitio.
- Así el pie mide siempre lo mismo (unos 260 px) y en cualquier pantalla se ve al menos un
  producto entero. Con la pantalla muy baja (un teléfono tumbado) ni eso cabe: el cajón entero se
  desplaza, con la cabecera pegada arriba y el total al final, como en un recibo.
- «Vaciar lista» es el único enlace rojo de su fila y, si la fila no cabe, es el que baja solo a
  la siguiente: lo destructivo queda aparte.

## Lista compartida (un enlace que trae una lista)

- Abrir un enlace **nunca cambia «Mi lista» sin preguntar**: aparece un aviso estrecho con lo que
  trae —foto, nombre, tipo, cantidad y lo que suma cada línea, a precios de hoy— y el total.
- Con la lista vacía hay una sola decisión: «Usar esta lista». Con productos propios, dos, y la
  principal es la que no pierde nada: «Sumar a mi lista»; «Reemplazar mi lista» va de botón
  secundario. Después, el aviso de siempre con «Deshacer».
- Las líneas viven en un recuadro que se desplaza por dentro: con una lista larga, el total y los
  botones no se van de la pantalla.
- Lo que el enlace traía y hoy no se puede llevar se dice en una nota con filete rojo, sobre los
  botones: se decide sabiendo lo que falta.

## Gráficos del panel («Estadísticas»)

Los datos son lo único que puede llamar la atención; el resto del gráfico se retira.

- **Un solo color de dato**, el verde de la marca, elegido aparte para cada tema y comprobado
  contra su fondo: `oklch(0.52 0.14 145)` en claro y `oklch(0.68 0.16 140)` en oscuro (el verde
  lima de los botones del tema oscuro deslumbra en una superficie grande). Los textos nunca van en
  ese color: usan los de texto del sitio.
- **Columnas finas** (24 px como mucho, aunque sobre sitio), con la punta redondeada y la base
  recta sobre el eje, separadas por al menos 2 px. Las barras horizontales, de 12 px.
- **Pocas cifras escritas**: sobre la columna más alta y sobre la última; las demás se leen con el
  eje, al señalarlas (ratón, dedo o flechas del teclado) o en la tabla que acompaña al gráfico.
- Eje y líneas de referencia finos y continuos, en los grises del sitio; marcas del eje enteras y
  redondas (no existe «media visita»).
- Las cifras de cabecera son fichas con número grande, no gráficos: un número solo no necesita ejes.

## Avisos y cambios en bloque del panel

El panel avisa mucho; para que los avisos se sigan leyendo, cada tipo tiene su sitio y su peso.

- **Lo que impide publicar** va en ámbar lleno: el «!» de la lista y el diálogo «Antes de guardar,
  completa esto». **Lo que solo conviene revisar** es más discreto: un enlace con un punto sobre la
  lista («9 cosas por revisar») y, en el producto, un recuadro con el borde izquierdo en ámbar.
  Nunca es rojo: el rojo queda para eliminar.
- **Ningún aviso depende solo del color**: el que pide una decisión lo dice con palabras y con el
  peso de la letra («nombre parecido: compruébalo», «sin producto: elígelo, o no se sube»).
- **La selección múltiple** no añade pantallas: la misma lista cambia sus filas por casillas, y una
  barra con borde verde reúne la cuenta, los atajos y las tres acciones. La única roja es «Eliminar».
- **Un diálogo largo deja sus botones a la vista**: lo que se desplaza es la lista de dentro
  (fotos del lote, avisos de la revisión), no el diálogo.
- **Todo cambio en bloque se puede deshacer** desde su aviso, y ese aviso no se va por apartar el
  cursor: conserva el tiempo que le quedaba.
- **La barra lateral se desplaza entera**, no solo la lista: las herramientas se van hacia arriba
  y el buscador, la cuenta, «cosas por revisar» y la barra de selección se quedan pegados. Con la
  lista como único tramo desplazable, en un portátil de 768 px de alto quedaban dos productos a la
  vista entre las herramientas y el pie. En el celular la barra no es fija y la lista conserva su
  propio alto.
- **Nada queda debajo de lo fijo**: la cabecera y el bloque del buscador miden distinto según el
  ancho de la ventana y lo que muestren, así que su alto se mide (`js/admin/ui/pinned-heights.js`)
  y el CSS lo declara como `scroll-padding`. El navegador lo respeta al tabular y el tutorial, al
  señalar: su foco se recorta a lo que de verdad se ve.

## Páginas de lectura (política de privacidad, Libro de Reclamaciones)

Comparten marco: cabecera mínima con el logotipo y «Volver a la tienda», un icono de trazo junto al
título y el papel cuadriculado de fondo. El texto no pasa de 65 caracteres por línea. La política
empieza por un resumen de cuatro líneas en un recuadro con el borde verde, porque casi nadie lee
más; los plazos van en una tabla de dos columnas que en el teléfono se apila.

## Descartes

- Fondo crema + serif de alto contraste + terracota: es el cliché "artesanal"; el papel aquí es frío y cuadriculado.
- Tarjetas con sombra gris difusa y degradados: sustituidas por bordes finos sobre papel.
- Hero con número grande + etiqueta + degradado: el encabezado es una línea manuscrita subrayada.
- Animaciones de entrada en cada sección: solo se anima lo que responde a una acción (cajón del carrito, toasts).
- Fichas grandes con foto para elegir **una** variante (la versión anterior): con catorce tipos
  ocupaban 750 px en el celular y obligaban a un viaje de ida y vuelta por cada tipo. Filas con
  cantidad: una sola pasada.
- Flechas «anterior / siguiente» o un carrusel de «más de esta marca» al final de la ficha: no dicen
  a dónde llevan y quedan a dos pantallas del pulgar. Las pestañas nombran cada destino y están
  arriba, donde se mira al abrir.
- En el catálogo en PDF, una página entera por producto con tipos: triplica las páginas y deja
  media hoja vacía cuando son pocos. Y repetir la tarjeta del producto por cada tipo: catorce veces
  el mismo nombre y el mismo precio.
- Alinear el botón de la tarjeta estirándolo o fijando su posición con `position: absolute`: tapa
  el precio en cuanto este crece. Se alinea el renglón, no el botón.
- Exigir un solo tipo de foto: el catálogo real mezcla afiches de marca y fotos de estudio sobre
  blanco. En lugar de prohibirlos, cada tipo tiene su tratamiento (arriba) y el recuadro mide
  siempre lo mismo, así la cuadrícula sigue ordenada.
- Recortar las fotos para llenar el recuadro (`object-fit: cover`): corta el texto de los afiches.
- Bandas de color plano o papel cuadriculado alrededor de una foto con fondo: se nota el rectángulo
  de la foto «pegado». Se prolongan sus bordes.
- Difuminar la foto entera como fondo (el recurso de las redes sociales): cuesta un filtro por
  tarjeta y ensucia los fondos lisos; prolongar el borde es más limpio y casi gratis.
