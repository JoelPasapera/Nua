# Nua: dirección visual

## Encargo

- **De qué trata:** tienda virtual general con siete departamentos (tecnología, hogar, moda, belleza,
  deportes y supermercado) y productos de alta rotación.
- **Para quién:** compradores en Lima y provincias que comparan precios desde el celular.
- **Trabajo principal:** que la persona encuentre rápido lo que busca en el catálogo y complete el pedido sin fricción.

## Paleta (oklch)

| Rol | Claro ("papel") | Oscuro ("pizarra") |
|---|---|---|
| `--color-bg` | `oklch(0.972 0.008 235)` hoja de pedido cuadriculada | `oklch(0.215 0.014 255)` |
| `--color-surface` | `oklch(0.995 0.002 235)` | `oklch(0.26 0.016 255)` |
| `--color-text` | `oklch(0.26 0.014 260)` grafito | `oklch(0.94 0.008 240)` |
| `--color-text-muted` | `oklch(0.47 0.014 260)` | `oklch(0.76 0.012 245)` |
| `--color-accent` | `oklch(0.45 0.17 263)` azul tinta | `oklch(0.76 0.12 255)` |
| `--color-margin` | `oklch(0.58 0.19 25)` rojo de margen | `oklch(0.7 0.16 25)` |
| `--color-grid` | `oklch(0.9 0.025 235)` líneas del cuaderno | `oklch(0.3 0.02 255)` |

Contraste WCAG (calculado, claro / oscuro): texto/fondo 14,4 / 14,7 · secundario/fondo 6,3 / 8,2 ·
acento/superficie 7,6 / 7,2 · texto de botón/acento 7,5 / 8,4 · rojo de margen/superficie 4,65 / 5,4.
Todos cumplen AA (4,5:1).

## Tipografía

- **Bricolage Grotesque** (variable, 400–800): titulares y nombres de producto. Trazos con
  carácter, cercanos a la rotulación de un mercado, sin caer en la serif "editorial".
- **Space Mono** (400/700): precios, contadores y etiquetas. Evoca la etiqueta de precio impresa.
- Cuerpo: `system-ui` para no cargar una tercera familia.
- Escala 1,2 → 1,25 (interfaz densa de catálogo).

## Composición

Una hoja de pedido: fondo cuadriculado y una **línea roja de margen** vertical que recorre el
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

1. **El elemento memorable:** los productos (renders con fondo transparente) "flotan" sobre un recorte
   de papel cuadriculado más denso, como objetos colocados sobre la hoja de pedido. La ficha repite la
   línea roja de margen junto a la galería.
2. La hoja cuadriculada es el lienzo; todo lo demás (tarjetas, botones) es sobrio: borde fino, sin sombras.
3. El rojo se gasta solo en el margen y en las rebajas; el azul tinta marca lo accionable.

## Descartes

- Fondo crema + serif de alto contraste + terracota: es el cliché "artesanal"; el papel aquí es frío y cuadriculado.
- Tarjetas con sombra gris difusa y degradados: sustituidas por bordes finos sobre papel.
- Hero con número grande + etiqueta + degradado: el encabezado es una línea manuscrita subrayada.
- Animaciones de entrada en cada sección: solo se anima lo que responde a una acción (cajón del carrito, toasts).
- Fotos de ambiente con fondos distintos: se eligieron renders homogéneos con fondo transparente para
  que el catálogo se vea ordenado y la cuadrícula se mantenga.
