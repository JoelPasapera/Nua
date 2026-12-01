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
   recorte de ese papel; al elegir otro aroma, el frasco cambia de color. Las fotos con fondo
   propio ocupan su recuadro entero, como una estampa pegada en la hoja.
2. La hoja cuadriculada es el lienzo; todo lo demás (tarjetas, botones) es sobrio: borde fino, sin sombras.
3. El rojo se gasta solo en el margen y en las rebajas; el azul tinta marca lo accionable.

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
- Exigir un solo tipo de foto: el catálogo real mezcla afiches de marca y fotos de estudio sobre
  blanco. En lugar de prohibirlos, cada tipo tiene su tratamiento (arriba) y el recuadro mide
  siempre lo mismo, así la cuadrícula sigue ordenada.
- Recortar las fotos para llenar el recuadro (`object-fit: cover`): corta el texto de los afiches.
- Bandas de color plano o papel cuadriculado alrededor de una foto con fondo: se nota el rectángulo
  de la foto «pegado». Se prolongan sus bordes.
- Difuminar la foto entera como fondo (el recurso de las redes sociales): cuesta un filtro por
  tarjeta y ensucia los fondos lisos; prolongar el borde es más limpio y casi gratis.
