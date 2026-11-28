"""Definición del catálogo de aseo de Núa: categorías, aromas y productos.

Cada producto indica cómo se modela (función `shot`) para cada variante. El
script build.py convierte esto en tomas 3D, imágenes WebP y data/catalogo.json.
Precios en soles; build.py los pasa a céntimos.
"""

CATEGORIES = [
    {"id": "jabones", "name": "Jabones y baño"},
    {"id": "jabon-barra", "name": "Jabones en barra", "parent": "jabones"},
    {"id": "jabon-liquido", "name": "Jabón líquido", "parent": "jabones"},
    {"id": "gel-ducha", "name": "Gel de ducha", "parent": "jabones"},
    {"id": "cabello", "name": "Cuidado del cabello"},
    {"id": "shampoo", "name": "Shampoo", "parent": "cabello"},
    {"id": "acondicionador", "name": "Acondicionador", "parent": "cabello"},
    {"id": "tratamientos", "name": "Tratamientos", "parent": "cabello"},
    {"id": "desodorantes", "name": "Desodorantes"},
    {"id": "roll-on", "name": "Roll-on", "parent": "desodorantes"},
    {"id": "barra", "name": "En barra", "parent": "desodorantes"},
    {"id": "spray", "name": "En spray", "parent": "desodorantes"},
    {"id": "piel", "name": "Cremas y piel"},
    {"id": "corporal", "name": "Cuidado corporal", "parent": "piel"},
    {"id": "manos", "name": "Manos", "parent": "piel"},
    {"id": "facial", "name": "Facial", "parent": "piel"},
    {"id": "solar", "name": "Protección solar", "parent": "piel"},
    {"id": "afeitado", "name": "Afeitado"},
    {"id": "afeitadoras", "name": "Afeitadoras", "parent": "afeitado"},
    {"id": "espumas", "name": "Espumas y lociones", "parent": "afeitado"},
    {"id": "brochas", "name": "Brochas y accesorios", "parent": "afeitado"},
    {"id": "toallas", "name": "Toallas y accesorios"},
    {"id": "toallas-bano", "name": "Toallas", "parent": "toallas"},
    {"id": "esponjas", "name": "Esponjas", "parent": "toallas"},
    {"id": "toallitas", "name": "Toallitas húmedas", "parent": "toallas"},
    {"id": "bucal", "name": "Higiene bucal"},
    {"id": "packs", "name": "Packs y regalos"},
]

# Aromas: color del envase, color de acento (banda y muestra) y color del jabón.
SCENTS = {
    "lavanda": {"label": "Lavanda", "body": "#b3a3dd", "accent": "#7f6bbd", "soap": "#cdb7e6"},
    "coco": {"label": "Coco", "body": "#f3ecdf", "accent": "#a67c52", "soap": "#f4eee2"},
    "menta": {"label": "Menta", "body": "#9ddcca", "accent": "#2f9e83", "soap": "#bfe9dc"},
    "avena": {"label": "Avena y miel", "body": "#ecd6a8", "accent": "#b8893f", "soap": "#e9d6ab"},
    "carbon": {"label": "Carbón activado", "body": "#34373e", "accent": "#5fc4a6", "soap": "#3b3e45"},
    "rosa": {"label": "Rosa mosqueta", "body": "#f1bcc1", "accent": "#c85a6a", "soap": "#f2c4c8"},
    "aloe": {"label": "Aloe vera", "body": "#c7e7a6", "accent": "#5e9e2c", "soap": "#cfe8b0"},
    "citricos": {"label": "Cítricos", "body": "#f7cd66", "accent": "#e08a1e", "soap": "#f8d77f"},
    "neutro": {"label": "Sin aroma", "body": "#f3f4f1", "accent": "#8a94a6", "soap": "#f5f5f2"},
    "sport": {"label": "Sport", "body": "#2f4a6b", "accent": "#5fb0e0", "soap": "#4a6688"},
    "argan": {"label": "Argán", "body": "#d9bd82", "accent": "#9b7a3c", "soap": "#d9bd82"},
    "aguacate": {"label": "Aguacate", "body": "#b4cf7a", "accent": "#5c7f2a", "soap": "#b4cf7a"},
    "karite": {"label": "Karité", "body": "#efe2c6", "accent": "#b08a4f", "soap": "#efe2c6"},
}

PAPER = "#fbf8f1"
INK = "#1f2a3d"


def label(title, subtitle, size, accent, paper=PAPER, ink=INK):
    return {"title": title, "subtitle": subtitle, "size": size, "paper": paper, "ink": ink, "accent": accent}


def scent_bottle(title, size, cap_kind="flip", oval=0.72, r=0.62, h=2.1, cap_color="#ffffff", dark_cap=False):
    """Fábrica de tomas para frascos cuyo color depende del aroma."""
    def shot(key):
        s = SCENTS[key]
        cap = s["accent"] if dark_cap else cap_color
        return {"model": "bottle", "params": {"body": s["body"], "capColor": cap, "capKind": cap_kind, "oval": oval, "r": r, "h": h,
                                              "label": label(title, s["label"], size, s["accent"])}}
    return shot


def scent_model(model, title, size, cap_from_accent=True, extra=None, body_white=False):
    def shot(key):
        s = SCENTS[key]
        params = {"body": "#ffffff" if body_white else s["body"], "capColor": s["accent"] if cap_from_accent else "#ffffff",
                  "label": label(title, s["label"], size, s["accent"])}
        params.update(extra or {})
        return {"model": model, "params": params}
    return shot


def soap_shot(title, size):
    def shot(key):
        s = SCENTS[key]
        return {"model": "soap", "params": {"body": s["soap"], "label": label(title, s["label"], size, s["accent"])}}
    return shot


TOWEL_COLORS = {
    "blanco": {"label": "Blanco", "color": "#ecece7", "stripe": "#aab3a4"},
    "salvia": {"label": "Verde salvia", "color": "#7f9c72", "stripe": "#55714a"},
    "gris": {"label": "Gris perla", "color": "#8c929b", "stripe": "#646b76"},
    "azul": {"label": "Azul petróleo", "color": "#3f6b80", "stripe": "#2b4c5c"},
    "arena": {"label": "Arena", "color": "#c4a87a", "stripe": "#937a50"},
}

POUF_COLORS = {"menta": ("Menta", "#8fd0c0"), "rosa": ("Rosa", "#f0a8b8"), "lila": ("Lila", "#b8a6e0")}
BRUSH_COLORS = {"azul": ("Azul", "#3f86c9"), "verde": ("Verde", "#6bbf3a"), "rosa": ("Rosa", "#e8789a")}


def towel_shot(count=3):
    def shot(key):
        t = TOWEL_COLORS[key]
        return {"model": "towels", "params": {"colors": [t["color"]] * count, "stripe": t["stripe"]}}
    return shot


# Cada producto: (slug, nombre, categoría, precio, antes, stock, etiquetas, descripción, specs,
#                 variantName, variantes [(id, etiqueta, color de muestra)], shot(id) o tomas fijas)
def scent_variants(*keys):
    return [(k, SCENTS[k]["label"], SCENTS[k]["accent"]) for k in keys]


PRODUCTS = [
    # ------------------------------ Jabones y baño ------------------------------
    dict(slug="jabon-artesanal-en-barra", name="Jabón artesanal en barra 100 g", category="jabon-barra", price=12.90, stock=120,
         tags=["jabón", "artesanal", "natural", "glicerina", "barra"],
         description="Elaborado en frío con aceites vegetales y glicerina natural. Limpia sin resecar y deja la piel suave. Envuelto en papel kraft compostable.",
         specs=[["Peso", "100 g"], ["Elaboración", "Proceso en frío"], ["Piel", "Todo tipo de piel"], ["Libre de", "Parabenos y sulfatos"]],
         variantName="Aroma", variants=scent_variants("lavanda", "avena", "carbon", "rosa", "coco"), shot=soap_shot("Jabón artesanal", "100 g")),
    dict(slug="jabon-exfoliante-de-cafe", name="Jabón exfoliante de café 120 g", category="jabon-barra", price=15.90, before=18.90, stock=60,
         tags=["jabón", "exfoliante", "café", "barra"],
         description="Con café molido que exfolia suavemente y activa la circulación. Ideal para codos, rodillas y pies.",
         specs=[["Peso", "120 g"], ["Exfoliante", "Café molido"], ["Uso", "2 a 3 veces por semana"]],
         shot=lambda _: {"model": "soap", "params": {"body": "#7a5638", "label": label("Jabón exfoliante", "Café", "120 g", "#7a5638")}}),
    dict(slug="jabon-liquido-para-manos-300-ml", name="Jabón líquido para manos 300 ml", category="jabon-liquido", price=16.90, stock=90,
         tags=["jabón líquido", "manos", "dosificador", "antibacterial"],
         description="Fórmula cremosa con glicerina que limpia a fondo y cuida las manos aunque las laves muchas veces al día. Dosificador que no gotea.",
         specs=[["Contenido", "300 ml"], ["Dosificador", "Bomba"], ["pH", "Neutro"]],
         variantName="Aroma", variants=scent_variants("aloe", "citricos", "lavanda"),
         shot=scent_bottle("Jabón de manos", "300 ml", cap_kind="pump", oval=1, r=0.6, h=1.75, cap_color="#ffffff", dark_cap=True)),
    dict(slug="recarga-jabon-liquido-1-l", name="Recarga de jabón líquido 1 L", category="jabon-liquido", price=29.90, before=34.90, stock=45,
         tags=["jabón líquido", "recarga", "ahorro", "manos"],
         description="Rinde para tres llenados del dosificador y genera menos plástico. Misma fórmula cremosa con glicerina.",
         specs=[["Contenido", "1 L"], ["Rinde", "3 recargas de 300 ml"]],
         variantName="Aroma", variants=scent_variants("aloe", "citricos"),
         shot=scent_bottle("Recarga jabón de manos", "1 L", cap_kind="screw", oval=0.62, r=0.82, h=2.5, dark_cap=True)),
    dict(slug="gel-de-ducha-500-ml", name="Gel de ducha 500 ml", category="gel-ducha", price=21.90, stock=110,
         tags=["gel de ducha", "baño", "espuma", "hidratante"],
         description="Espuma abundante y suave que limpia sin resecar. Con extracto de aloe y vitamina E. Aroma que dura en la piel.",
         specs=[["Contenido", "500 ml"], ["Con", "Aloe vera y vitamina E"], ["pH", "5,5"]],
         variantName="Aroma", variants=scent_variants("coco", "menta", "citricos", "lavanda"),
         shot=scent_bottle("Gel de ducha", "500 ml", oval=0.62, r=0.66, h=2.3)),
    dict(slug="gel-de-ducha-hombre-sport-400-ml", name="Gel de ducha hombre Sport 400 ml", category="gel-ducha", price=21.90, stock=70,
         tags=["gel de ducha", "hombre", "sport", "3 en 1"],
         description="Tres en uno: cuerpo, cabello y rostro. Notas frescas y amaderadas que te acompañan todo el día.",
         specs=[["Contenido", "400 ml"], ["Uso", "Cuerpo, cabello y rostro"]],
         shot=lambda _: scent_bottle("Gel de ducha 3 en 1", "400 ml", oval=0.6, r=0.64, h=2.25, cap_color="#1c2533")("sport")),

    # ------------------------------ Cabello ------------------------------
    dict(slug="shampoo-sin-sulfatos-400-ml", name="Shampoo sin sulfatos 400 ml", category="shampoo", price=26.90, before=31.90, stock=95,
         tags=["shampoo", "sin sulfatos", "cabello", "natural"],
         description="Limpieza suave que respeta el color y la hidratación natural del cabello. Sin sulfatos, siliconas ni parabenos.",
         specs=[["Contenido", "400 ml"], ["Libre de", "Sulfatos, siliconas y parabenos"], ["Cabello", "Todo tipo"]],
         variantName="Aroma", variants=scent_variants("lavanda", "coco", "menta"),
         shot=scent_bottle("Shampoo", "400 ml", oval=0.72)),
    dict(slug="shampoo-anticaspa-carbon-400-ml", name="Shampoo anticaspa con carbón 400 ml", category="shampoo", price=28.90, stock=40,
         tags=["shampoo", "anticaspa", "carbón activado", "cuero cabelludo"],
         description="El carbón activado absorbe el exceso de grasa y el zinc controla la caspa desde el primer lavado.",
         specs=[["Contenido", "400 ml"], ["Activos", "Carbón activado y piritionato de zinc"]],
         shot=lambda _: scent_bottle("Shampoo anticaspa", "400 ml", oval=0.72, cap_color="#5fc4a6")("carbon")),
    dict(slug="shampoo-para-ninos-300-ml", name="Shampoo para niños 300 ml", category="shampoo", price=22.90, stock=55,
         tags=["shampoo", "niños", "no pica los ojos", "suave"],
         description="Fórmula suave que no pica los ojos y desenreda. Aroma dulce a manzana.",
         specs=[["Contenido", "300 ml"], ["Edad", "Desde 3 años"], ["Fórmula", "No pica los ojos"]],
         shot=lambda _: {"model": "bottle", "params": {"body": "#ffd1dc", "capColor": "#7cc8ef", "capKind": "flip", "oval": 0.75, "r": 0.58, "h": 1.85,
                                                       "label": label("Shampoo niños", "Manzana", "300 ml", "#7cc8ef")}}),
    dict(slug="acondicionador-400-ml", name="Acondicionador 400 ml", category="acondicionador", price=26.90, stock=80,
         tags=["acondicionador", "cabello", "desenredante", "brillo"],
         description="Desenreda, suaviza y aporta brillo sin apelmazar. Con aceite de coco y proteína de trigo.",
         specs=[["Contenido", "400 ml"], ["Con", "Aceite de coco y proteína de trigo"]],
         variantName="Aroma", variants=scent_variants("coco", "lavanda"),
         shot=scent_bottle("Acondicionador", "400 ml", oval=0.72, dark_cap=True)),
    dict(slug="mascarilla-capilar-250-g", name="Mascarilla capilar 250 g", category="tratamientos", price=34.90, before=39.90, stock=35,
         tags=["mascarilla", "tratamiento", "hidratación", "cabello seco"],
         description="Tratamiento intensivo para cabello seco o dañado. Aplica 5 minutos después del shampoo y enjuaga.",
         specs=[["Contenido", "250 g"], ["Uso", "1 a 2 veces por semana"]],
         variantName="Ingrediente", variants=scent_variants("argan", "aguacate"),
         shot=scent_model("jar", "Mascarilla capilar", "250 g", extra={"r": 0.9, "h": 0.8})),
    dict(slug="aceite-capilar-de-argan-30-ml", name="Aceite capilar de argán 30 ml", category="tratamientos", price=39.90, stock=25,
         tags=["aceite", "argán", "puntas", "brillo", "frizz"],
         description="Unas gotas en medios y puntas controlan el frizz y dan brillo sin dejar grasa. Frasco de vidrio ámbar con gotero.",
         specs=[["Contenido", "30 ml"], ["Ingrediente", "Aceite de argán puro"], ["Envase", "Vidrio ámbar"]],
         shot=lambda _: {"model": "bottle", "params": {"body": "#8a531f", "glass": True, "capColor": "#1c1c1c", "capKind": "dropper", "r": 0.45, "h": 1.2,
                                                       "shoulder": 0.3, "neck": 0.18, "label": label("Aceite capilar", "Argán", "30 ml", "#c9a86a")}}),

    # ------------------------------ Desodorantes ------------------------------
    dict(slug="desodorante-roll-on-50-ml", name="Desodorante roll-on 50 ml", category="roll-on", price=14.90, stock=150,
         tags=["desodorante", "roll-on", "48 horas", "sin alcohol"],
         description="Protección de 48 horas sin alcohol y sin manchar la ropa. Se seca en segundos.",
         specs=[["Contenido", "50 ml"], ["Protección", "48 horas"], ["Sin", "Alcohol"]],
         variantName="Aroma", variants=scent_variants("neutro", "aloe", "lavanda"),
         shot=scent_model("rollOn", "Desodorante", "50 ml", body_white=True)),
    dict(slug="desodorante-roll-on-hombre-sport", name="Desodorante roll-on hombre Sport 50 ml", category="roll-on", price=14.90, stock=100,
         tags=["desodorante", "roll-on", "hombre", "sport"],
         description="Protección de 48 horas para el día más activo. Fragancia fresca y deportiva.",
         specs=[["Contenido", "50 ml"], ["Protección", "48 horas"]],
         shot=lambda _: scent_model("rollOn", "Desodorante", "50 ml", body_white=True)("sport")),
    dict(slug="desodorante-natural-en-barra-60-g", name="Desodorante natural en barra 60 g", category="barra", price=24.90, before=29.90, stock=40,
         tags=["desodorante", "natural", "barra", "sin aluminio", "bicarbonato"],
         description="Sin sales de aluminio: neutraliza el olor con bicarbonato y aceite de coco. Deja respirar la piel.",
         specs=[["Contenido", "60 g"], ["Sin", "Aluminio ni alcohol"], ["Activos", "Bicarbonato y aceite de coco"]],
         variantName="Aroma", variants=scent_variants("carbon", "coco"),
         shot=lambda key: {"model": "stick", "params": {"body": SCENTS[key]["body"], "capColor": "#f1f3f5",
                                                        "label": label("Desodorante", SCENTS[key]["label"], "60 g", SCENTS[key]["accent"],
                                                                       paper=SCENTS[key]["body"], ink="#ffffff" if key == "carbon" else INK)}}),
    dict(slug="desodorante-en-spray-150-ml", name="Desodorante en spray 150 ml", category="spray", price=18.90, stock=85,
         tags=["desodorante", "spray", "aerosol", "secado rápido"],
         description="Secado instantáneo y frescura de 48 horas. Válvula de bruma fina que rinde más.",
         specs=[["Contenido", "150 ml"], ["Protección", "48 horas"]],
         variantName="Aroma", variants=scent_variants("sport", "menta", "rosa"),
         shot=lambda key: {"model": "sprayCan", "params": {"body": "#000", "capColor": SCENTS[key]["accent"] if key != "sport" else "#1c2533", "r": 0.4, "h": 2.0,
                                                           "label": label("Desodorante spray", SCENTS[key]["label"], "150 ml", SCENTS[key]["accent"],
                                                                          paper=SCENTS[key]["body"], ink="#ffffff" if key == "sport" else INK)}}),

    # ------------------------------ Cremas y piel ------------------------------
    dict(slug="crema-corporal-500-ml", name="Crema corporal hidratante 500 ml", category="corporal", price=32.90, before=37.90, stock=70,
         tags=["crema", "corporal", "hidratante", "piel seca"],
         description="Hidratación de 24 horas que se absorbe rápido y no deja sensación grasosa. Con manteca de karité.",
         specs=[["Contenido", "500 ml"], ["Hidratación", "24 horas"], ["Con", "Manteca de karité"]],
         variantName="Aroma", variants=scent_variants("coco", "avena", "rosa"),
         shot=lambda key: {"model": "bottle", "params": {"body": "#f7f3ec", "capColor": SCENTS[key]["accent"], "capKind": "pump", "r": 0.66, "h": 1.9,
                                                         "label": label("Crema corporal", SCENTS[key]["label"], "500 ml", SCENTS[key]["accent"])}}),
    dict(slug="crema-de-manos-75-ml", name="Crema de manos 75 ml", category="manos", price=16.90, stock=120,
         tags=["crema", "manos", "hidratante", "tubo", "cartera"],
         description="Repara manos secas y agrietadas en pocos días. Tamaño ideal para la cartera o el escritorio.",
         specs=[["Contenido", "75 ml"], ["Absorción", "Rápida"]],
         variantName="Aroma", variants=scent_variants("aloe", "karite", "lavanda"),
         shot=scent_model("tube", "Crema de manos", "75 ml", body_white=True)),
    dict(slug="crema-facial-hidratante-50-g", name="Crema facial hidratante 50 g", category="facial", price=44.90, stock=30,
         tags=["crema", "facial", "hidratante", "rostro", "antiedad"],
         description="Textura ligera para el día y la noche. Hidrata, unifica el tono y suaviza líneas finas.",
         specs=[["Contenido", "50 g"], ["Uso", "Mañana y noche"], ["Piel", "Normal a seca"]],
         variantName="Ingrediente", variants=scent_variants("rosa", "aloe"),
         shot=lambda key: {"model": "jar", "params": {"body": "#f7f3ec", "capColor": SCENTS[key]["body"], "r": 0.85, "h": 0.65,
                                                      "label": label("Crema facial", SCENTS[key]["label"], "50 g", SCENTS[key]["accent"])}}),
    dict(slug="serum-facial-vitamina-c-30-ml", name="Sérum facial con vitamina C 30 ml", category="facial", price=54.90, before=64.90, stock=20,
         tags=["sérum", "vitamina C", "facial", "luminosidad", "manchas"],
         description="Vitamina C estabilizada que ilumina, atenúa manchas y protege del daño ambiental. Unas gotas cada mañana.",
         specs=[["Contenido", "30 ml"], ["Activo", "Vitamina C al 10 %"], ["Envase", "Vidrio con gotero"]],
         shot=lambda _: {"model": "bottle", "params": {"body": "#d9731f", "glass": True, "capColor": "#f4f4f4", "capKind": "dropper", "r": 0.42, "h": 1.15,
                                                       "shoulder": 0.28, "neck": 0.17, "label": label("Sérum facial", "Vitamina C", "30 ml", "#e8892a")}}),
    dict(slug="protector-solar-fps-50-120-ml", name="Protector solar FPS 50 120 ml", category="solar", price=49.90, stock=50,
         tags=["protector solar", "bloqueador", "FPS 50", "sol", "verano"],
         description="Protección muy alta frente a rayos UVA y UVB. Toque seco, no deja la piel blanca y resiste al agua.",
         specs=[["Contenido", "120 ml"], ["Protección", "FPS 50, UVA y UVB"], ["Resistente al agua", "Sí, 80 minutos"]],
         shot=lambda _: {"model": "tube", "params": {"body": "#ffffff", "capColor": "#f08a24", "r": 0.5, "length": 2.4,
                                                     "label": label("Protector solar", "FPS 50", "120 ml", "#f08a24", paper="#ffffff")}}),

    # ------------------------------ Afeitado ------------------------------
    dict(slug="afeitadora-de-4-hojas", name="Afeitadora de 4 hojas", category="afeitadoras", price=19.90, stock=90,
         tags=["afeitadora", "rasuradora", "4 hojas", "hombre"],
         description="Cuatro hojas de acero con banda lubricante de aloe para un afeitado al ras y sin irritación. Mango antideslizante.",
         specs=[["Hojas", "4"], ["Banda", "Aloe vera"], ["Mango", "Antideslizante"]],
         variantName="Color", variants=[("verde", "Verde", "#7cbf3a"), ("azul", "Azul", "#3f86c9")],
         shot=lambda key: {"model": "razor", "lift": 0.18, "params": {"body": "#1f2a3d", "grip": "#7cbf3a" if key == "verde" else "#3f86c9",
                                                                      "strip": "#7cbf3a" if key == "verde" else "#7fd1f0"}}),
    dict(slug="afeitadora-clasica-de-seguridad", name="Afeitadora clásica de seguridad", category="afeitadoras", price=69.90, stock=18,
         tags=["afeitadora", "seguridad", "metal", "clásica", "cero plástico"],
         description="Afeitadora de doble filo en metal, para toda la vida: solo cambias la hoja. Incluye 5 hojas de repuesto.",
         specs=[["Material", "Aleación de zinc"], ["Incluye", "5 hojas de doble filo"]],
         variantName="Acabado", variants=[("plata", "Plata", "#c9cdd3"), ("dorado", "Dorado", "#c9a86a")],
         shot=lambda key: {"model": "safetyRazor", "lift": 0.18, "params": {"tone": "#d9dde3" if key == "plata" else "#d4b06a"}}),
    dict(slug="espuma-de-afeitar-200-ml", name="Espuma de afeitar 200 ml", category="espumas", price=17.90, stock=75,
         tags=["espuma", "afeitar", "afeitado", "piel sensible"],
         description="Espuma densa que suaviza la barba y protege la piel durante el afeitado.",
         specs=[["Contenido", "200 ml"], ["Piel", "Normal y sensible"]],
         variantName="Tipo", variants=[("menta", "Menta", SCENTS["menta"]["accent"]), ("aloe", "Piel sensible", SCENTS["aloe"]["accent"])],
         shot=lambda key: {"model": "sprayCan", "params": {"body": "#000", "capColor": "#1f2a3d",
                                                           "label": label("Espuma de afeitar", "Menta" if key == "menta" else "Piel sensible", "200 ml",
                                                                          SCENTS[key]["accent"], paper="#f5faf7")}}),
    dict(slug="locion-after-shave-100-ml", name="Loción after shave 100 ml", category="espumas", price=24.90, stock=40,
         tags=["after shave", "loción", "afeitado", "calmante"],
         description="Calma y refresca la piel después del afeitado. Sin alcohol, con hamamelis y mentol.",
         specs=[["Contenido", "100 ml"], ["Sin", "Alcohol"], ["Con", "Hamamelis y mentol"]],
         shot=lambda _: {"model": "bottle", "params": {"body": "#2f6f73", "glass": True, "capColor": "#1c1c1c", "capKind": "screw", "r": 0.55, "h": 1.4,
                                                       "oval": 0.55, "shoulder": 0.22, "neck": 0.2, "label": label("After shave", "Menta", "100 ml", "#5fc4a6")}}),
    dict(slug="brocha-de-afeitar", name="Brocha de afeitar", category="brochas", price=39.90, stock=22,
         tags=["brocha", "afeitado", "espuma", "regalo"],
         description="Cerdas sintéticas suaves que levantan espuma cremosa en segundos. Mango con aro dorado.",
         specs=[["Cerdas", "Sintéticas tipo tejón"], ["Altura", "11 cm"]],
         variantName="Mango", variants=[("madera", "Madera", "#6b4426"), ("negro", "Negro", "#22252b")],
         shot=lambda key: {"model": "brush", "params": {"handle": "#6b4426" if key == "madera" else "#22252b", "bristles": "#ece5d8"}}),

    # ------------------------------ Toallas y accesorios ------------------------------
    dict(slug="toalla-de-bano-70x140", name="Toalla de baño 70 × 140 cm", category="toallas-bano", price=49.90, stock=60,
         tags=["toalla", "baño", "algodón", "500 g/m²"],
         description="Rizo de algodón peinado de 500 g/m²: absorbente, suave y de secado rápido. Ribete tejido en el borde.",
         specs=[["Medidas", "70 × 140 cm"], ["Material", "100 % algodón peinado"], ["Gramaje", "500 g/m²"]],
         variantName="Color", variants=[(k, v["label"], v["color"]) for k, v in TOWEL_COLORS.items() if k != "arena"],
         shot=towel_shot(3)),
    dict(slug="toalla-de-mano-50x90", name="Toalla de mano 50 × 90 cm", category="toallas-bano", price=24.90, stock=80,
         tags=["toalla", "mano", "algodón"],
         description="Del mismo rizo de algodón que la toalla de baño, en tamaño para el lavatorio.",
         specs=[["Medidas", "50 × 90 cm"], ["Material", "100 % algodón peinado"]],
         variantName="Color", variants=[(k, TOWEL_COLORS[k]["label"], TOWEL_COLORS[k]["color"]) for k in ("blanco", "salvia", "arena")],
         shot=towel_shot(2)),
    dict(slug="juego-de-3-toallas", name="Juego de 3 toallas", category="toallas-bano", price=119.90, before=139.90, stock=15,
         tags=["toallas", "juego", "regalo", "algodón"],
         description="Toalla de baño, toalla de mano y toalla de cara en tonos combinados. Ideal para regalar.",
         specs=[["Incluye", "70 × 140, 50 × 90 y 30 × 30 cm"], ["Material", "100 % algodón peinado"]],
         shot=lambda _: {"model": "towels", "params": {"colors": ["#7f9c72", "#c4a87a", "#f4f4f1"], "stripe": "#55714a"}}),
    dict(slug="esponja-de-bano", name="Esponja de baño", category="esponjas", price=9.90, stock=130,
         tags=["esponja", "malla", "baño", "exfoliante"],
         description="Malla suave que multiplica la espuma del gel y exfolia con delicadeza. Con cordón para colgar.",
         specs=[["Material", "Malla de nylon"], ["Cambio recomendado", "Cada 2 meses"]],
         variantName="Color", variants=[(k, v[0], v[1]) for k, v in POUF_COLORS.items()],
         shot=lambda key: {"model": "pouf", "params": {"color": POUF_COLORS[key][1]}}),
    dict(slug="toallitas-humedas-80-unidades", name="Toallitas húmedas (80 unidades)", category="toallitas", price=8.90, stock=200,
         tags=["toallitas", "húmedas", "bebé", "viaje"],
         description="Toallitas suaves y resistentes, sin alcohol. Tapa que mantiene la humedad hasta la última.",
         specs=[["Unidades", "80"], ["Sin", "Alcohol ni perfume fuerte"]],
         variantName="Tipo", variants=[("avena", "Avena", SCENTS["avena"]["accent"]), ("aloe", "Aloe vera", SCENTS["aloe"]["accent"])],
         shot=lambda key: {"model": "wipes", "params": {"body": "#f4f9fc", "lid": SCENTS[key]["accent"],
                                                        "label": label("Toallitas húmedas", f'{SCENTS[key]["label"]} · 80 und.', "", SCENTS[key]["accent"])}}),

    # ------------------------------ Higiene bucal ------------------------------
    dict(slug="cepillo-dental-cerdas-suaves", name="Cepillo dental de cerdas suaves", category="bucal", price=6.90, stock=250,
         tags=["cepillo", "dental", "dientes", "suave"],
         description="Cerdas suaves con puntas redondeadas que cuidan las encías. Mango ergonómico con agarre de goma.",
         specs=[["Cerdas", "Suaves"], ["Cambio recomendado", "Cada 3 meses"]],
         variantName="Color", variants=[(k, v[0], v[1]) for k, v in BRUSH_COLORS.items()],
         shot=lambda key: {"model": "toothbrush", "lift": 0.18, "params": {"body": "#ffffff", "accent": BRUSH_COLORS[key][1]}}),
    dict(slug="pasta-dental-con-fluor-100-ml", name="Pasta dental con flúor 100 ml", category="bucal", price=9.90, stock=180,
         tags=["pasta dental", "dientes", "flúor", "menta"],
         description="Protección anticaries con flúor y aliento fresco por horas. Sabor menta suave.",
         specs=[["Contenido", "100 ml"], ["Flúor", "1450 ppm"]],
         shot=lambda _: {"model": "tube", "params": {"body": "#ffffff", "capColor": "#2f9e83", "r": 0.45, "length": 2.5,
                                                     "label": label("Pasta dental", "Menta", "100 ml", "#2f9e83", paper="#ffffff")}}),
    dict(slug="pasta-dental-blanqueadora-carbon", name="Pasta dental blanqueadora con carbón 75 ml", category="bucal", price=11.90, stock=60,
         tags=["pasta dental", "blanqueadora", "carbón activado"],
         description="El carbón activado remueve manchas superficiales para una sonrisa más blanca, sin dañar el esmalte.",
         specs=[["Contenido", "75 ml"], ["Activo", "Carbón activado"]],
         shot=lambda _: {"model": "tube", "params": {"body": "#ffffff", "capColor": "#34373e", "r": 0.42, "length": 2.3,
                                                     "label": label("Pasta blanqueadora", "Carbón activado", "75 ml", "#34373e", paper="#2d3036", ink="#ffffff")}}),
    dict(slug="enjuague-bucal-500-ml", name="Enjuague bucal 500 ml", category="bucal", price=18.90, stock=70,
         tags=["enjuague bucal", "aliento", "sin alcohol"],
         description="Sin alcohol, no arde. Combate las bacterias del mal aliento y fortalece el esmalte.",
         specs=[["Contenido", "500 ml"], ["Sin", "Alcohol"]],
         shot=lambda _: {"model": "bottle", "params": {"body": "#7fd1c4", "glass": True, "capColor": "#ffffff", "capKind": "tall", "r": 0.6, "h": 2.2, "oval": 0.7,
                                                       "label": label("Enjuague bucal", "Menta fresca", "500 ml", "#2f9e83")}}),
]


# ------------------------------ Packs (tomas compuestas) ------------------------------
def bottle_item(key, title, size, x, z=0.0, rot=0.0, **kw):
    item = scent_bottle(title, size, **kw)(key)
    item.update({"x": x, "z": z, "rotY": rot})
    return item


PACKS = [
    dict(slug="kit-de-bano-relajante", name="Kit de baño relajante", category="packs", price=79.90, before=99.90, stock=25,
         tags=["kit", "regalo", "baño", "lavanda", "pack"],
         description="Shampoo, gel de ducha y jabón artesanal de lavanda, más una esponja de baño. Llega listo para regalar.",
         specs=[["Incluye", "Shampoo 400 ml, gel de ducha 500 ml, jabón 100 g y esponja"], ["Aroma", "Lavanda"]],
         items=[
             bottle_item("lavanda", "Shampoo", "400 ml", -0.75, -0.3, 0.15),
             bottle_item("lavanda", "Gel de ducha", "500 ml", 0.55, -0.45, -0.1, oval=0.62, r=0.66, h=2.3),
             {"model": "soap", "params": {"body": SCENTS["lavanda"]["soap"], "label": label("Jabón artesanal", "Lavanda", "100 g", SCENTS["lavanda"]["accent"])}, "x": -0.6, "z": 1.0, "rotY": 0.3},
             {"model": "pouf", "params": {"color": "#b8a6e0"}, "x": 1.25, "z": 0.75, "scale": 0.7},
         ]),
    dict(slug="kit-de-afeitado-clasico", name="Kit de afeitado clásico", category="packs", price=129.90, before=159.90, stock=12,
         tags=["kit", "afeitado", "regalo", "hombre", "pack"],
         description="Afeitadora de seguridad, brocha, espuma de afeitar y loción after shave. El regalo perfecto.",
         specs=[["Incluye", "Afeitadora de seguridad, brocha, espuma 200 ml y after shave 100 ml"]],
         items=[
             {"model": "sprayCan", "params": {"body": "#000", "capColor": "#1f2a3d", "label": label("Espuma de afeitar", "Menta", "200 ml", SCENTS["menta"]["accent"], paper="#f5faf7")}, "x": -0.9, "z": -0.4},
             {"model": "bottle", "params": {"body": "#2f6f73", "glass": True, "capColor": "#1c1c1c", "capKind": "screw", "r": 0.55, "h": 1.4, "oval": 0.55, "shoulder": 0.22, "neck": 0.2,
                                            "label": label("After shave", "Menta", "100 ml", "#5fc4a6")}, "x": 0.25, "z": -0.5},
             {"model": "brush", "params": {"handle": "#6b4426", "bristles": "#ece5d8"}, "x": 1.25, "z": 0.25},
             {"model": "safetyRazor", "params": {"tone": "#d9dde3"}, "x": -0.25, "z": 1.0, "lift": 0.05},
         ]),
    dict(slug="kit-viajero", name="Kit viajero de aseo", category="packs", price=39.90, before=47.90, stock=40,
         tags=["kit", "viaje", "mini", "pack"],
         description="Lo esencial para tu maleta de mano: shampoo y gel de ducha de 100 ml, cepillo y pasta dental.",
         specs=[["Incluye", "Shampoo 100 ml, gel 100 ml, cepillo dental y pasta 100 ml"], ["Apto para", "Equipaje de mano"]],
         items=[
             bottle_item("menta", "Shampoo", "100 ml", -0.6, -0.2, 0.1, r=0.42, h=1.35, oval=0.7),
             bottle_item("coco", "Gel de ducha", "100 ml", 0.35, -0.3, -0.1, r=0.42, h=1.35, oval=0.62),
             {"model": "tube", "params": {"body": "#ffffff", "capColor": "#2f9e83", "r": 0.36, "length": 1.8, "label": label("Pasta dental", "Menta", "100 ml", "#2f9e83", paper="#ffffff")}, "x": 1.15, "z": 0.2},
             {"model": "toothbrush", "params": {"body": "#ffffff", "accent": "#6bbf3a"}, "x": -0.2, "z": 1.05, "lift": 0.05, "scale": 0.8},
         ]),
]
