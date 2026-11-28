// @ts-check

/**
 * @file Modelos 3D procedurales de productos de aseo.
 * Responsabilidad única: construir cada tipo de envase o producto como un
 * THREE.Group apoyado en y = 0, a partir de parámetros (colores y etiqueta).
 *
 * Herramienta interna para producir las imágenes del catálogo; no forma parte
 * de la tienda.
 */

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { embossTexture, labelTexture, noiseTexture } from "./labels.js";

/** @typedef {import("./labels.js").LabelSpec} LabelSpec */

/* ------------------------------------------------------------------ */
/* Materiales                                                          */
/* ------------------------------------------------------------------ */

/**
 * Plástico brillante con barniz.
 * @param {string} color
 * @param {number} [roughness]
 * @returns {THREE.MeshPhysicalMaterial}
 */
function plastic(color, roughness = 0.32) {
  return new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: 0.6, clearcoatRoughness: 0.25 });
}

/**
 * @param {string} color
 * @param {number} [roughness]
 * @returns {THREE.MeshStandardMaterial}
 */
function metal(color = "#d9dde3", roughness = 0.22) {
  return new THREE.MeshStandardMaterial({ color, metalness: 1, roughness });
}

/**
 * @param {string} color
 * @param {number} [roughness]
 * @returns {THREE.MeshStandardMaterial}
 */
function matte(color, roughness = 0.75) {
  return new THREE.MeshStandardMaterial({ color, roughness });
}

/**
 * Material de etiqueta de papel (algo satinado).
 * @param {LabelSpec} spec
 * @returns {THREE.MeshPhysicalMaterial}
 */
function labelMaterial(spec) {
  return new THREE.MeshPhysicalMaterial({
    map: labelTexture(spec),
    roughness: 0.45,
    clearcoat: 0.3,
    transparent: spec.transparent === true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
}

/* ------------------------------------------------------------------ */
/* Geometría base                                                      */
/* ------------------------------------------------------------------ */

/**
 * Sólido de revolución a partir de un perfil [radio, altura].
 * @param {Array<[number, number]>} profile
 * @param {number} [segments]
 * @returns {THREE.LatheGeometry}
 */
function lathe(profile, segments = 96) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), segments);
}

/**
 * Perfil de envase: base redondeada, cuerpo recto, hombro curvo y cuello.
 * @param {Object} o
 * @param {number} o.r        Radio del cuerpo.
 * @param {number} o.h        Altura hasta el inicio del hombro.
 * @param {number} o.shoulder Altura del hombro.
 * @param {number} o.neck     Radio del cuello.
 * @param {number} o.neckH    Altura del cuello.
 * @param {number} [o.base]   Radio del redondeo de la base.
 * @param {number} [o.taper]  Radio en la base respecto al cuerpo (1 = recto).
 * @returns {Array<[number, number]>}
 */
function bottleProfile({ r, h, shoulder, neck, neckH, base = 0.08, taper = 1 }) {
  /** @type {Array<[number, number]>} */
  const points = [[0, 0]];
  const rb = r * taper;
  // Base redondeada (cuarto de círculo).
  for (let i = 0; i <= 8; i += 1) {
    const a = (Math.PI / 2) * (i / 8);
    points.push([rb - base + Math.sin(a) * base, base - Math.cos(a) * base]);
  }
  // Cuerpo (con ligera conicidad si taper ≠ 1).
  for (let i = 1; i <= 12; i += 1) {
    const t = i / 12;
    points.push([rb + (r - rb) * t, base + (h - base) * t]);
  }
  // Hombro: curva suave del cuerpo al cuello.
  for (let i = 1; i <= 16; i += 1) {
    const t = i / 16;
    const ease = Math.sin((t * Math.PI) / 2);
    points.push([r + (neck - r) * (1 - Math.cos((t * Math.PI) / 2)), h + shoulder * ease]);
  }
  points.push([neck, h + shoulder + neckH]);
  points.push([0, h + shoulder + neckH]);
  return points;
}

/**
 * Banda de etiqueta que envuelve la parte frontal de un cilindro.
 * @param {LabelSpec} spec
 * @param {number} radius
 * @param {number} height
 * @param {number} y        Centro vertical.
 * @param {number} [arc]    Ángulo cubierto (rad).
 * @returns {THREE.Mesh}
 */
function labelBand(spec, radius, height, y, arc = 2.5) {
  const geometry = new THREE.CylinderGeometry(radius, radius, height, 96, 1, true, -arc / 2, arc);
  // Solo la parte central de la banda mira a la cámara: el texto se limita a ella.
  const mesh = new THREE.Mesh(geometry, labelMaterial({ wrap: 0.62, ...spec }));
  mesh.position.y = y;
  return mesh;
}

/* ------------------------------------------------------------------ */
/* Tapas                                                               */
/* ------------------------------------------------------------------ */

/**
 * @param {string} kind   "flip" | "screw" | "pump" | "tall" | "dropper" | "disc"
 * @param {number} r      Radio de la tapa.
 * @param {string} color
 * @returns {THREE.Group}
 */
function cap(kind, r, color) {
  const group = new THREE.Group();
  const material = plastic(color, 0.28);

  if (kind === "pump") {
    const collar = new THREE.Mesh(lathe([[0, 0], [r, 0], [r, 0.2], [r * 0.85, 0.26], [0, 0.26]]), material);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.32, 32), material);
    stem.position.y = 0.4;
    const head = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.17, 0.26, 4, 0.06), material);
    head.position.set(0.04, 0.6, 0);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.34, 24), material);
    nozzle.rotation.z = Math.PI / 2;
    nozzle.position.set(0.36, 0.63, 0);
    group.add(collar, stem, head, nozzle);
    return group;
  }

  if (kind === "dropper") {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.3, 48), metal("#c9a86a", 0.3));
    collar.position.y = 0.15;
    const bulb = new THREE.Mesh(lathe([[0, 0.3], [r * 0.7, 0.3], [r * 0.75, 0.45], [r * 0.62, 0.7], [r * 0.5, 0.82], [0, 0.88]]), matte(color, 0.55));
    group.add(collar, bulb);
    return group;
  }

  /** Alturas por tipo. */
  const heights = { flip: 0.42, screw: 0.3, tall: 0.62, disc: 0.16 };
  const h = heights[/** @type {"flip"} */ (kind)] ?? 0.3;
  const round = Math.min(0.07, h / 3);
  /** @type {Array<[number, number]>} */
  const profile = [[0, 0], [r, 0], [r, h - round]];
  for (let i = 1; i <= 6; i += 1) {
    const a = (Math.PI / 2) * (i / 6);
    profile.push([r - round + Math.cos(a) * round, h - round + Math.sin(a) * round]);
  }
  profile.push([0, h]);
  group.add(new THREE.Mesh(lathe(profile), material));

  if (kind === "flip") {
    // Pestaña de apertura.
    const tab = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.05, 0.08, 2, 0.02), material);
    tab.position.set(0, h - 0.08, r + 0.02);
    group.add(tab);
    const seam = new THREE.Mesh(new THREE.TorusGeometry(r * 1.002, 0.006, 6, 96), matte("#00000033"));
    seam.rotation.x = Math.PI / 2;
    seam.position.y = h * 0.62;
    group.add(seam);
  }
  return group;
}

/* ------------------------------------------------------------------ */
/* Envases                                                             */
/* ------------------------------------------------------------------ */

/**
 * @typedef {Object} BottleParams
 * @property {string} body
 * @property {string} capColor
 * @property {LabelSpec} label
 * @property {"flip" | "screw" | "pump" | "tall" | "dropper"} capKind
 * @property {number} [r]
 * @property {number} [h]
 * @property {number} [oval]       Escala en profundidad (1 = redondo).
 * @property {number} [shoulder]
 * @property {number} [neck]
 * @property {number} [taper]
 * @property {boolean} [glass]
 */

/**
 * Frasco genérico (shampoo, gel, crema corporal, enjuague, aceite).
 * @param {BottleParams} p
 * @returns {THREE.Group}
 */
export function bottle(p) {
  const r = p.r ?? 0.62;
  const h = p.h ?? 2.1;
  const shoulder = p.shoulder ?? 0.4;
  const neck = p.neck ?? 0.22;
  const neckH = 0.16;
  const group = new THREE.Group();

  const bodyMaterial = p.glass === true
    ? new THREE.MeshPhysicalMaterial({ color: p.body, roughness: 0.08, clearcoat: 1, metalness: 0, transmission: 0, sheen: 0 })
    : plastic(p.body);

  const shell = new THREE.Group();
  shell.add(new THREE.Mesh(lathe(bottleProfile({ r, h, shoulder, neck, neckH, taper: p.taper })), bodyMaterial));
  const labelH = h * 0.62;
  shell.add(labelBand(p.label, r * (p.taper !== undefined ? 1.0 : 1.0) + 0.006, labelH, 0.1 + labelH / 2 + h * 0.06, 2.4));
  shell.scale.z = p.oval ?? 1;
  group.add(shell);

  const top = cap(p.capKind, neck * 1.25 + (p.capKind === "flip" || p.capKind === "tall" ? 0.12 : 0.04), p.capColor);
  top.position.y = h + shoulder + neckH * 0.4;
  group.add(top);
  return group;
}

/**
 * Tubo flexible (crema de manos, pasta dental, protector solar), apoyado en la tapa.
 * @param {{ body: string, capColor: string, label: LabelSpec, r?: number, length?: number }} p
 * @returns {THREE.Group}
 */
export function tube(p) {
  const r = p.r ?? 0.42;
  const length = p.length ?? 2.3;
  const group = new THREE.Group();

  const capH = 0.4;
  const top = cap("flip", r * 0.82, p.capColor);
  group.add(top);

  const shoulder = new THREE.Mesh(lathe([[r * 0.82, 0], [r * 0.9, 0.04], [r, 0.12]]), plastic(p.body));
  shoulder.position.y = capH;
  group.add(shoulder);

  // Cuerpo: sección circular que se aplana hacia el sellado superior.
  const rows = 60;
  const cols = 96;
  const positions = [];
  const uvs = [];
  const indices = [];
  const y0 = capH + 0.12;
  let lastA = r;
  for (let i = 0; i <= rows; i += 1) {
    const t = i / rows;
    const s = THREE.MathUtils.smoothstep(t, 0.3, 1);
    const a = r * (1 + 0.38 * s);
    const b = r * Math.max(0.025, 1 - s);
    lastA = a;
    for (let j = 0; j <= cols; j += 1) {
      const theta = (j / cols) * Math.PI * 2;
      positions.push(a * Math.cos(theta), y0 + t * length, b * Math.sin(theta));
      uvs.push(j / cols, t);
    }
  }
  for (let i = 0; i < rows; i += 1) {
    for (let j = 0; j < cols; j += 1) {
      const k = i * (cols + 1) + j;
      indices.push(k, k + cols + 1, k + 1, k + 1, k + cols + 1, k + cols + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const texture = labelTexture({ ...p.label, width: 2048, height: 1024, wrap: 0.3 });
  texture.wrapS = THREE.RepeatWrapping;
  // θ crece de derecha a izquierda vista de frente: se invierte u. La cara
  // frontal (θ = π/2, u = 0,25) debe mostrar el centro del diseño (u = 0,5).
  texture.repeat.x = -1;
  texture.offset.x = 0.75;
  const body = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({ map: texture, roughness: 0.35, clearcoat: 0.5, side: THREE.DoubleSide }));
  group.add(body);

  // Sellado plano con estrías.
  const crimp = new THREE.Mesh(new RoundedBoxGeometry(lastA * 2, 0.2, 0.05, 2, 0.02), plastic(p.label.paper, 0.5));
  crimp.position.y = y0 + length + 0.08;
  group.add(crimp);
  return group;
}

/**
 * Pote de crema o mascarilla.
 * @param {{ body: string, capColor: string, label: LabelSpec, r?: number, h?: number }} p
 * @returns {THREE.Group}
 */
export function jar(p) {
  const r = p.r ?? 0.95;
  const h = p.h ?? 0.75;
  const group = new THREE.Group();
  const base = 0.1;
  /** @type {Array<[number, number]>} */
  const profile = [[0, 0]];
  for (let i = 0; i <= 8; i += 1) {
    const a = (Math.PI / 2) * (i / 8);
    profile.push([r - base + Math.sin(a) * base, base - Math.cos(a) * base]);
  }
  profile.push([r, h], [r * 0.88, h], [r * 0.88, h + 0.12], [0, h + 0.12]);
  group.add(new THREE.Mesh(lathe(profile), plastic(p.body, 0.2)));
  group.add(labelBand({ ...p.label, width: 2048, height: 768, wrap: 0.45 }, r + 0.006, h * 0.7, h * 0.48, 2.6));

  const capGroup = cap("screw", r + 0.03, p.capColor);
  capGroup.scale.y = 1.35;
  capGroup.position.y = h + 0.02;
  group.add(capGroup);

  // Hoja grabada en la tapa.
  const decal = new THREE.Mesh(
    new THREE.CircleGeometry(r * 0.8, 64),
    new THREE.MeshStandardMaterial({ map: embossTexture(p.label.ink), transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  decal.rotation.x = -Math.PI / 2;
  decal.position.y = h + 0.02 + 0.3 * 1.35 + 0.002;
  group.add(decal);
  return group;
}

/**
 * Desodorante roll-on.
 * @param {{ body: string, capColor: string, label: LabelSpec }} p
 * @returns {THREE.Group}
 */
export function rollOn(p) {
  const group = new THREE.Group();
  /** @type {Array<[number, number]>} */
  const profile = [[0, 0], [0.5, 0], [0.57, 0.06], [0.6, 0.18], [0.6, 0.66], [0.54, 0.9], [0.46, 1.08], [0.44, 1.25], [0.44, 1.32], [0, 1.32]];
  group.add(new THREE.Mesh(lathe(profile), plastic(p.body, 0.2)));
  group.add(labelBand({ ...p.label, height: 760 }, 0.606, 0.46, 0.42, 2.3));
  /** @type {Array<[number, number]>} */
  const capProfile = [[0, 0], [0.47, 0], [0.47, 0.5]];
  for (let i = 1; i <= 12; i += 1) {
    const a = (Math.PI / 2) * (i / 12);
    capProfile.push([0.47 * Math.cos(a), 0.5 + 0.42 * Math.sin(a)]);
  }
  const capMesh = new THREE.Mesh(lathe(capProfile), plastic(p.capColor, 0.25));
  capMesh.position.y = 1.18;
  group.add(capMesh);
  return group;
}

/**
 * Desodorante en barra (envase ovalado).
 * @param {{ body: string, capColor: string, label: LabelSpec }} p
 * @returns {THREE.Group}
 */
export function stick(p) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.95, 2.0, 0.58, 6, 0.24), plastic(p.body, 0.3));
  body.position.y = 1.0;
  const capMesh = new THREE.Mesh(new RoundedBoxGeometry(0.97, 0.62, 0.6, 6, 0.24), plastic(p.capColor, 0.25));
  capMesh.position.y = 2.24;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 1.3), labelMaterial({ ...p.label, width: 560, height: 1024 }));
  label.position.set(0, 1.0, 0.291);
  group.add(body, capMesh, label);
  return group;
}

/**
 * Lata de aerosol (desodorante en spray, espuma de afeitar).
 * @param {{ body: string, capColor: string, label: LabelSpec, r?: number, h?: number }} p
 * @returns {THREE.Group}
 */
export function sprayCan(p) {
  const r = p.r ?? 0.45;
  const h = p.h ?? 2.1;
  const group = new THREE.Group();
  /** @type {Array<[number, number]>} */
  const profile = [[0, 0], [r - 0.05, 0], [r, 0.05], [r, h]];
  for (let i = 1; i <= 10; i += 1) {
    const a = (Math.PI / 2) * (i / 10);
    profile.push([r - (r - 0.2) * Math.sin(a), h + 0.22 * Math.sin(a)]);
  }
  profile.push([0.2, h + 0.3], [0, h + 0.3]);
  group.add(new THREE.Mesh(lathe(profile), metal("#cfd4da", 0.3)));
  // Impresión que da la vuelta completa.
  const printed = new THREE.Mesh(
    new THREE.CylinderGeometry(r + 0.004, r + 0.004, h - 0.14, 96, 1, true, -Math.PI, Math.PI * 2),
    labelMaterial({ ...p.label, width: 2048, height: 1024, wrap: 0.27 }),
  );
  printed.position.y = 0.07 + (h - 0.14) / 2;
  group.add(printed);
  const capMesh = cap("tall", r - 0.01, p.capColor);
  capMesh.scale.y = 1.0;
  capMesh.position.y = h + 0.02;
  group.add(capMesh);
  return group;
}

/**
 * Jabón en barra con banda de papel kraft.
 * @param {{ body: string, label: LabelSpec, wrapped?: boolean }} p
 * @returns {THREE.Group}
 */
export function soap(p) {
  const group = new THREE.Group();
  const w = 1.7;
  const h = 0.55;
  const d = 1.1;
  const bar = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 6, 0.16), new THREE.MeshPhysicalMaterial({ color: p.body, roughness: 0.55, sheen: 0.3 }));
  bar.position.y = h / 2;
  group.add(bar);

  if (p.wrapped === false) {
    const emboss = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.9),
      new THREE.MeshStandardMaterial({ map: embossTexture(new THREE.Color(p.body).multiplyScalar(0.8).getStyle()), transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    emboss.rotation.x = -Math.PI / 2;
    emboss.position.y = h + 0.001;
    group.add(emboss);
    return group;
  }

  // Banda: cajas finas que rodean el centro de la barra.
  const kraft = matte("#c9a676", 0.85);
  const front = labelMaterial({ ...p.label, width: 640, height: 640, paper: "#d7b98c" });
  const bandW = 0.68;
  const band = new THREE.Mesh(new THREE.BoxGeometry(bandW, h + 0.012, d + 0.012), [kraft, kraft, kraft, kraft, front, kraft]);
  band.position.y = h / 2;
  group.add(band);
  const topPrint = new THREE.Mesh(
    new THREE.PlaneGeometry(bandW * 0.9, bandW * 0.9),
    new THREE.MeshStandardMaterial({ map: embossTexture(p.label.ink), transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3 }),
  );
  topPrint.rotation.x = -Math.PI / 2;
  topPrint.position.y = h + 0.008;
  group.add(topPrint);
  return group;
}

/**
 * Afeitadora de cartucho, flotando en diagonal.
 * @param {{ body: string, grip: string, strip: string }} p
 * @returns {THREE.Group}
 */
export function razor(p) {
  const group = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.9, 0.06),
    new THREE.Vector3(0, 1.8, -0.02),
    new THREE.Vector3(0, 2.5, 0.08),
  ]);
  const handle = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.1, 32), plastic(p.body, 0.25));
  const gripCurve = new THREE.CatmullRomCurve3(curve.getPoints(40).slice(8, 26));
  const grip = new THREE.Mesh(new THREE.TubeGeometry(gripCurve, 40, 0.112, 32), matte(p.grip, 0.6));
  const end = new THREE.Mesh(new THREE.SphereGeometry(0.1, 32, 16), plastic(p.body, 0.25));
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.22, 24), plastic(p.body, 0.25));
  neck.position.set(0, 2.6, 0.08);

  const head = new THREE.Group();
  head.position.set(0, 2.78, 0.1);
  head.rotation.x = -0.35;
  const shell = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.32, 0.14, 4, 0.05), plastic("#2b2f36", 0.35));
  head.add(shell);
  for (let i = 0; i < 4; i += 1) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.022, 0.02), metal("#eef1f4", 0.12));
    blade.position.set(0, -0.08 + i * 0.05, 0.075);
    head.add(blade);
  }
  const strip = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.07, 0.03, 2, 0.012), matte(p.strip, 0.5));
  strip.position.set(0, 0.12, 0.075);
  head.add(strip);

  group.add(handle, grip, end, neck, head);
  group.rotation.set(0.35, 0.3, -0.75);
  return group;
}

/**
 * Afeitadora clásica de seguridad (metal).
 * @param {{ tone: string }} p
 * @returns {THREE.Group}
 */
export function safetyRazor(p) {
  const group = new THREE.Group();
  const knurl = noiseTexture(256, 2);
  knurl.repeat.set(6, 18);
  const handleMat = new THREE.MeshStandardMaterial({ color: p.tone, metalness: 1, roughness: 0.35, bumpMap: knurl, bumpScale: 0.6 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.1, 48), handleMat);
  handle.position.y = 1.05;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 32, 16), metal(p.tone, 0.2));
  const plate = new THREE.Mesh(new RoundedBoxGeometry(1.0, 0.1, 0.44, 3, 0.03), metal(p.tone, 0.18));
  plate.position.y = 2.18;
  const capTop = new THREE.Mesh(new RoundedBoxGeometry(0.98, 0.14, 0.4, 4, 0.07), metal(p.tone, 0.15));
  capTop.position.y = 2.3;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.02, 0.46), metal("#f4f6f8", 0.1));
  blade.position.y = 2.235;
  group.add(handle, knob, plate, capTop, blade);
  group.rotation.set(0.3, 0.4, -0.7);
  return group;
}

/**
 * Brocha de afeitar.
 * @param {{ handle: string, bristles: string }} p
 * @returns {THREE.Group}
 */
export function brush(p) {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(lathe([[0, 0], [0.48, 0], [0.5, 0.06], [0.42, 0.3], [0.34, 0.7], [0.38, 0.95], [0.4, 1.0], [0, 1.0]]), plastic(p.handle, 0.3)));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.025, 12, 64), metal("#c9a86a", 0.25));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.8;
  group.add(ring);
  const fibers = noiseTexture(512, 1);
  fibers.repeat.set(10, 2);
  /** @type {Array<[number, number]>} */
  const knot = [[0, 1.0], [0.36, 1.0], [0.44, 1.3], [0.56, 1.7]];
  for (let i = 1; i <= 10; i += 1) {
    const a = (Math.PI / 2) * (i / 10);
    knot.push([0.56 * Math.cos(a), 1.7 + 0.45 * Math.sin(a)]);
  }
  const gradient = document.createElement("canvas");
  gradient.width = 8;
  gradient.height = 256;
  const g = /** @type {CanvasRenderingContext2D} */ (gradient.getContext("2d"));
  const fill = g.createLinearGradient(0, 0, 0, 256);
  fill.addColorStop(0, p.bristles);
  fill.addColorStop(0.45, p.bristles);
  fill.addColorStop(0.7, "#6b5a4a");
  fill.addColorStop(1, "#3a2f27");
  g.fillStyle = fill;
  g.fillRect(0, 0, 8, 256);
  const gradientMap = new THREE.CanvasTexture(gradient);
  gradientMap.colorSpace = THREE.SRGBColorSpace;
  group.add(new THREE.Mesh(lathe(knot), new THREE.MeshStandardMaterial({ map: gradientMap, roughness: 0.95, bumpMap: fibers, bumpScale: 1.5 })));
  return group;
}

/**
 * Pila de toallas dobladas.
 * @param {{ colors: string[], stripe: string, sizes?: number }} p
 * @returns {THREE.Group}
 */
export function towels(p) {
  const group = new THREE.Group();
  const terry = noiseTexture(512, 2);
  terry.repeat.set(4, 4);

  // Banda tejida (dobby) cerca del borde frontal.
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));

  let y = 0;
  p.colors.forEach((color, index) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = p.stripe;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(60, 0, 26, 512);
    ctx.fillRect(98, 0, 8, 512);
    ctx.globalAlpha = 1;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    // El rizo absorbe la luz: menos reflejo ambiental para que el color no se lave.
    const material = new THREE.MeshStandardMaterial({ map, roughness: 1, bumpMap: terry, bumpScale: 2.2, envMapIntensity: 0.35 });
    const thickness = 0.3;
    const towel = new THREE.Mesh(new RoundedBoxGeometry(2.3 - index * 0.04, thickness, 1.45, 6, 0.1), material);
    towel.position.set(index * 0.03, y + thickness / 2, index % 2 === 0 ? 0 : 0.03);
    towel.rotation.y = index * 0.025;
    y += thickness - 0.02;
    group.add(towel);
    // Se clona el canvas en cada vuelta: la textura anterior conserva su copia.
    map.image = (() => {
      const copy = document.createElement("canvas");
      copy.width = 512;
      copy.height = 512;
      /** @type {CanvasRenderingContext2D} */ (copy.getContext("2d")).drawImage(canvas, 0, 0);
      return copy;
    })();
  });
  return group;
}

/**
 * Esponja de baño (malla).
 * @param {{ color: string }} p
 * @returns {THREE.Group}
 */
export function pouf(p) {
  const group = new THREE.Group();
  const geometry = new THREE.IcosahedronGeometry(0.9, 24);
  const position = geometry.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    v.fromBufferAttribute(position, i);
    const n = v.clone().normalize();
    const wave = Math.sin(n.x * 23 + n.y * 7) * Math.cos(n.y * 21 - n.z * 9) * Math.sin(n.z * 19 + n.x * 5);
    const folds = Math.sin(n.x * 9) * Math.sin(n.y * 8) * Math.sin(n.z * 10);
    v.copy(n.multiplyScalar(0.9 + wave * 0.07 + folds * 0.06));
    position.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.85, bumpMap: noiseTexture(512, 1), bumpScale: 3 }));
  mesh.position.y = 0.9;
  const cord = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 12, 48), matte(p.color, 0.7));
  cord.position.set(0, 1.92, 0);
  group.add(mesh, cord);
  return group;
}

/**
 * Cepillo dental, flotando en diagonal.
 * @param {{ body: string, accent: string }} p
 * @returns {THREE.Group}
 */
export function toothbrush(p) {
  const group = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 2.0, 8, 32), plastic(p.body, 0.25));
  handle.scale.z = 0.62;
  handle.position.y = 1.1;
  const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.7, 8, 32), matte(p.accent, 0.55));
  grip.scale.set(1, 1, 0.66);
  grip.position.y = 0.9;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.6, 24), plastic(p.body, 0.25));
  neck.scale.z = 0.6;
  neck.position.y = 2.45;
  const head = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.6, 0.1, 4, 0.04), plastic(p.body, 0.25));
  head.position.y = 2.95;
  group.add(handle, grip, neck, head);
  const tuft = new THREE.CylinderGeometry(0.02, 0.022, 0.2, 8);
  for (let row = 0; row < 9; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      const color = col === 1 && row % 2 === 0 ? p.accent : "#f4f7f9";
      const bristle = new THREE.Mesh(tuft, matte(color, 0.6));
      bristle.rotation.x = Math.PI / 2;
      bristle.position.set(-0.07 + col * 0.07, 2.72 + row * 0.058, 0.15);
      group.add(bristle);
    }
  }
  group.rotation.set(0.25, -0.35, -0.7);
  return group;
}

/**
 * Paquete de toallitas húmedas con tapa.
 * @param {{ body: string, lid: string, label: LabelSpec }} p
 * @returns {THREE.Group}
 */
export function wipes(p) {
  const group = new THREE.Group();
  const pack = new THREE.Mesh(new RoundedBoxGeometry(2.3, 0.6, 1.45, 8, 0.28), new THREE.MeshPhysicalMaterial({ color: p.body, roughness: 0.4, clearcoat: 0.4 }));
  pack.position.y = 0.3;
  pack.scale.y = 0.95;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.06), labelMaterial({ ...p.label, width: 1024, height: 640, transparent: true }));
  label.rotation.x = -Math.PI / 2;
  label.position.set(-0.05, 0.583, 0.12);
  const lid = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.06, 0.42, 3, 0.03), plastic(p.lid, 0.3));
  lid.position.set(0, 0.6, -0.42);
  group.add(pack, label, lid);
  return group;
}

/** Tabla de constructores por nombre, para el estudio. */
export const MODELS = Object.freeze({ bottle, tube, jar, rollOn, stick, sprayCan, soap, razor, safetyRazor, brush, towels, pouf, toothbrush, wipes });
