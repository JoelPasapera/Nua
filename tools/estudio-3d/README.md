# Estudio 3D de Núa

Herramienta interna que genera las imágenes del catálogo: modela cada producto en 3D
(frascos, barras de jabón, tubos, desodorantes, afeitadoras, toallas…), le pone la etiqueta
de la marca y lo renderiza con luz de estudio y fondo transparente. **No forma parte de la
tienda**: la tienda sigue sin dependencias.

## Requisitos

- Node 18+ (solo para instalar three.js), Python 3.10+, Pillow y Playwright con Chrome.

```bash
cd tools/estudio-3d
npm install                          # instala three.js (solo para el estudio)
cp ../../assets/img/logo-hoja.svg .  # la hoja que va en las etiquetas
cp ../../assets/fonts/*.woff2 .      # las fuentes de las etiquetas
pip install pillow playwright
```

## Añadir o cambiar productos

1. Edita `catalog_def.py`: categorías, aromas (`SCENTS`) y productos. Cada producto indica
   su modelo 3D (`bottle`, `tube`, `jar`, `rollOn`, `stick`, `sprayCan`, `soap`, `razor`,
   `safetyRazor`, `brush`, `towels`, `pouf`, `toothbrush`, `wipes`) y sus variantes.
2. Ejecuta `python3 build.py ../..` desde esta carpeta. Renderiza todo, escribe las imágenes
   WebP en `assets/productos/` y regenera `data/catalogo.json`.
3. Sube `VERSION` en `sw.js` para que los navegadores descarguen lo nuevo.

| Archivo | Responsabilidad |
|---|---|
| `models.js` | Geometría y materiales de cada tipo de producto |
| `labels.js` | Etiquetas dibujadas en canvas (hoja, NÚA, nombre, aroma, contenido) |
| `studio.js` | Escena, luces, sombra y encuadre automático |
| `shoot.py` | Controla Chrome y guarda cada toma en PNG |
| `build.py` | Arma las tomas, convierte a WebP y escribe el catálogo |
| `catalog_def.py` | Qué se vende: productos, precios, aromas y textos |
