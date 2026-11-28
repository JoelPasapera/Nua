"""Genera las imágenes y data/catalogo.json del catálogo de aseo de Núa.

Uso: python3 build.py <ruta-del-proyecto>
  1. Arma las tomas 3D (una por variante + una de grupo o de otro ángulo).
  2. Las renderiza con shoot.py (estudio three.js en Chrome).
  3. Las convierte a WebP (800 px y miniatura de 360 px) en assets/productos/.
  4. Escribe data/catalogo.json.
"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image

from catalog_def import CATEGORIES, PACKS, PRODUCTS

HERE = Path(__file__).parent

# Separación entre unidades en las tomas de grupo, según el modelo.
SPACING = {"soap": 1.85, "jar": 2.0, "rollOn": 1.3, "stick": 1.15, "sprayCan": 1.05, "tube": 1.25, "pouf": 1.85,
           "razor": 0.95, "safetyRazor": 1.05, "brush": 1.25, "toothbrush": 0.75, "wipes": 2.5, "bottle": 1.45}
ELEVATION = {"soap": 30, "jar": 26, "wipes": 38, "towels": 22, "pouf": 12}

LINES = {
    "Núa Men": {"gel-de-ducha-hombre-sport-400-ml", "desodorante-roll-on-hombre-sport", "afeitadora-de-4-hojas",
                "afeitadora-clasica-de-seguridad", "espuma-de-afeitar-200-ml", "locion-after-shave-100-ml",
                "brocha-de-afeitar", "kit-de-afeitado-clasico"},
    "Núa Kids": {"shampoo-para-ninos-300-ml"},
    "Núa Home": {"toalla-de-bano-70x140", "toalla-de-mano-50x90", "juego-de-3-toallas", "esponja-de-bano", "toallitas-humedas-80-unidades"},
    "Núa Dental": {"cepillo-dental-cerdas-suaves", "pasta-dental-con-fluor-100-ml", "pasta-dental-blanqueadora-carbon", "enjuague-bucal-500-ml"},
    "Núa Skin": {"crema-facial-hidratante-50-g", "serum-facial-vitamina-c-30-ml", "protector-solar-fps-50-120-ml"},
}


def line_of(slug):
    for name, slugs in LINES.items():
        if slug in slugs:
            return name
    return "Núa Botánica"


def group_items(product):
    """Toma de grupo: todas las variantes juntas."""
    keys = [v[0] for v in product["variants"]]
    first = product["shot"](keys[0])
    model = first["model"]

    if model == "towels":
        # Una pila con una toalla de cada color.
        from catalog_def import TOWEL_COLORS
        colors = [TOWEL_COLORS[k]["color"] for k in keys]
        return [{"model": "towels", "params": {"colors": colors, "stripe": "#9aa59a"}}]

    spacing = SPACING.get(model, 1.4)
    if model == "bottle":
        spacing = first["params"].get("r", 0.62) * 2 + 0.3
    if model in ("jar",):
        spacing = first["params"].get("r", 0.95) * 2 + 0.25

    items = []
    count = len(keys)
    if model == "soap" and count > 3:
        # Jabones en dos filas escalonadas para que no queden diminutos.
        front = (count + 1) // 2
        for i, key in enumerate(keys):
            row = 0 if i < front else 1
            col = i if row == 0 else i - front
            per_row = front if row == 0 else count - front
            item = product["shot"](key)
            item["x"] = (col - (per_row - 1) / 2) * 1.85
            item["z"] = 0.75 - row * 1.35
            item["rotY"] = 0.12 * (col - (per_row - 1) / 2)
            items.append(item)
        return items
    for i, key in enumerate(keys):
        item = product["shot"](key)
        item["x"] = (i - (count - 1) / 2) * spacing
        item["z"] = -0.35 * (i % 2)
        item["rotY"] = 0.08 * (i - (count - 1) / 2)
        items.append(item)
    return items


def to_webp(png, dest, size):
    image = Image.open(png).convert("RGBA")
    image.thumbnail((size, size), Image.LANCZOS)
    dest.parent.mkdir(parents=True, exist_ok=True)
    image.save(dest, "WEBP", quality=82, method=5)


def main(project):
    shots = []
    plan = []  # (producto, lista de (nombre de toma, archivo destino base))

    def add(name, items, azimuth=22, elevation=16, margin=1.08):
        shots.append({"name": name, "spec": {"size": 1100, "items": items, "azimuth": azimuth, "elevation": elevation, "margin": margin}})

    for product in PRODUCTS:
        product.setdefault("variants", [("unica", "Única", None)])
        first = product["shot"](product["variants"][0][0])
        elev = ELEVATION.get(first["model"], 16)
        entry = {"product": product, "variant_files": [], "extra": None}
        for key, _label, _color in product["variants"]:
            name = f'{product["slug"]}__{key}'
            add(name, [product["shot"](key)], elevation=elev)
            entry["variant_files"].append((key, name))
        if len(product["variants"]) > 1:
            add(f'{product["slug"]}__grupo', group_items(product), azimuth=14, elevation=elev + 6, margin=0.94)
            entry["extra"] = ("grupo", f'{product["slug"]}__grupo')
        else:
            # Acercamiento a la etiqueta desde el otro lado.
            add(f'{product["slug"]}__detalle', [product["shot"](product["variants"][0][0])], azimuth=-20, elevation=elev + 2, margin=0.68)
            entry["extra"] = ("detalle", f'{product["slug"]}__detalle')
        plan.append(entry)

    for pack in PACKS:
        pack["variants"] = [("unica", "Única", None)]
        add(f'{pack["slug"]}__unica', pack["items"], azimuth=16, elevation=22)
        add(f'{pack["slug"]}__alterno', pack["items"], azimuth=-28, elevation=26)
        plan.append({"product": pack, "variant_files": [("unica", f'{pack["slug"]}__unica')], "extra": ("alterno", f'{pack["slug"]}__alterno')})

    specs_file = HERE / "catalog_shots.json"
    specs_file.write_text(json.dumps(shots))
    raw = HERE / "out_catalog"
    print(f"{len(shots)} tomas", flush=True)
    subprocess.run(["python3", str(HERE / "shoot.py"), str(specs_file), str(raw)], check=True)

    assets = project / "assets" / "productos"
    if assets.exists():
        shutil.rmtree(assets)

    products_json = []
    dates = [f"2026-{m:02d}-{d:02d}" for m in range(1, 12) for d in (3, 17)]
    for index, entry in enumerate(plan):
        product = entry["product"]
        slug = product["slug"]
        folder = f"assets/productos/{slug}"

        variants_json = []
        for key, shot_name in entry["variant_files"]:
            image = f"{folder}/{key}.webp"
            thumb = f"{folder}/{key}-min.webp"
            to_webp(raw / f"{shot_name}.png", project / image, 800)
            to_webp(raw / f"{shot_name}.png", project / thumb, 360)
            label, color = next((v[1], v[2]) for v in product["variants"] if v[0] == key)
            variant = {"id": key, "label": label, "image": image, "thumbnail": thumb}
            if color:
                variant["color"] = color
            variants_json.append(variant)

        extra_kind, extra_shot = entry["extra"]
        extra_image = f"{folder}/{extra_kind}.webp"
        extra_thumb = f"{folder}/{extra_kind}-min.webp"
        to_webp(raw / f"{extra_shot}.png", project / extra_image, 800)
        to_webp(raw / f"{extra_shot}.png", project / extra_thumb, 360)

        seed = sum(ord(c) for c in slug)
        item = {
            "id": f"p{index + 1:03d}",
            "slug": slug,
            "name": product["name"],
            "brand": line_of(slug),
            "category": product["category"],
            "price": round(product["price"] * 100),
            "rating": round(4.1 + (seed % 9) / 10, 1),
            "reviews": seed * 7 % 380 + 12,
            "stock": product["stock"],
            "createdAt": dates[seed % len(dates)],
            "tags": product["tags"],
            "description": product["description"],
            "specs": product["specs"],
            "thumbnail": variants_json[0]["thumbnail"],
            "hoverThumbnail": extra_thumb,
            "images": [variants_json[0]["image"], extra_image],
        }
        if product.get("before"):
            item["compareAt"] = round(product["before"] * 100)
        if len(variants_json) > 1:
            item["variantName"] = product["variantName"]
            item["variants"] = variants_json
        products_json.append(item)

    catalog = {
        "version": 2,
        "currency": "PEN",
        "imageCredits": "Renders 3D propios generados con tools/estudio-3d (three.js). Marca Núa.",
        "categories": CATEGORIES,
        "products": products_json,
    }
    (project / "data" / "catalogo.json").write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(len(products_json), "productos escritos")


if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve())
