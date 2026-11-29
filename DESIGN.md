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

## Principios

1. **El elemento memorable:** los envases son renders 3D propios, todos con la misma luz de estudio y
   la etiqueta de la marca (hoja + NÚA), apoyados sobre un recorte de papel cuadriculado. Al elegir
   otro aroma, el frasco de la foto cambia de color.
2. La hoja cuadriculada es el lienzo; todo lo demás (tarjetas, botones) es sobrio: borde fino, sin sombras.
3. El rojo se gasta solo en el margen y en las rebajas; el azul tinta marca lo accionable.

## Descartes

- Fondo crema + serif de alto contraste + terracota: es el cliché "artesanal"; el papel aquí es frío y cuadriculado.
- Tarjetas con sombra gris difusa y degradados: sustituidas por bordes finos sobre papel.
- Hero con número grande + etiqueta + degradado: el encabezado es una línea manuscrita subrayada.
- Animaciones de entrada en cada sección: solo se anima lo que responde a una acción (cajón del carrito, toasts).
- Fotos de ambiente con fondos distintos: se eligieron renders homogéneos con fondo transparente para
  que el catálogo se vea ordenado y la cuadrícula se mantenga.
