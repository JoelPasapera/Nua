// @ts-check

/**
 * @file Estudio fotográfico virtual.
 * Responsabilidad única: montar la escena (luz de estudio, reflejos, sombra de
 * contacto), encuadrar uno o varios productos y devolver la imagen PNG con
 * fondo transparente.
 *
 * Se controla desde Playwright con window.studio.render(spec).
 */

import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { loadLabelAssets } from "./labels.js";
import { MODELS } from "./models.js";

/**
 * @typedef {Object} Item
 * @property {keyof typeof MODELS} model
 * @property {any} params
 * @property {number} [x]
 * @property {number} [z]
 * @property {number} [rotY]
 * @property {number} [scale]
 * @property {number} [lift]   Altura del punto más bajo sobre el suelo (objetos que flotan).
 */

/**
 * @typedef {Object} ShotSpec
 * @property {Item[]} items
 * @property {number} [size]      Lado de la imagen en px.
 * @property {number} [azimuth]   Grados alrededor del producto.
 * @property {number} [elevation] Grados sobre el horizonte.
 * @property {number} [margin]    Aire alrededor (1 = justo).
 */

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x000000, 0);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.85;

// Luz principal desde arriba a la izquierda, con sombra suave.
const key = new THREE.DirectionalLight(0xffffff, 1.6);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.radius = 8;
key.shadow.blurSamples = 20;
key.shadow.bias = -0.0004;
scene.add(key, key.target);

// Relleno cálido desde la derecha.
const fill = new THREE.DirectionalLight(0xfff3e0, 0.45);
scene.add(fill);

// Suelo invisible que solo recibe la sombra.
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.16 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 200);

/** @type {THREE.Group | null} */
let current = null;

/**
 * @param {ShotSpec} spec
 * @returns {string} PNG en data URL.
 */
function render(spec) {
  const size = spec.size ?? 1200;
  renderer.setSize(size, size, false);

  if (current !== null) {
    scene.remove(current);
  }
  current = new THREE.Group();
  for (const item of spec.items) {
    const object = MODELS[item.model](item.params);
    const holder = new THREE.Group();
    holder.add(object);
    holder.position.set(item.x ?? 0, 0, item.z ?? 0);
    holder.rotation.y = item.rotY ?? 0;
    holder.scale.setScalar(item.scale ?? 1);
    // Apoya el objeto: su punto más bajo queda a la altura pedida.
    holder.updateMatrixWorld(true);
    const lowest = new THREE.Box3().setFromObject(holder).min.y;
    holder.position.y += (item.lift ?? 0) - lowest;
    current.add(holder);
  }
  current.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.castShadow = true;
    }
  });
  scene.add(current);

  // Encuadre automático por la esfera envolvente.
  const box = new THREE.Box3().setFromObject(current);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const center = sphere.center;
  const az = THREE.MathUtils.degToRad(spec.azimuth ?? 22);
  const el = THREE.MathUtils.degToRad(spec.elevation ?? 16);
  const fov = THREE.MathUtils.degToRad(camera.fov);
  const distance = (sphere.radius * (spec.margin ?? 1.08)) / Math.sin(fov / 2);
  camera.position.set(
    center.x + Math.sin(az) * Math.cos(el) * distance,
    center.y + Math.sin(el) * distance,
    center.z + Math.cos(az) * Math.cos(el) * distance,
  );
  camera.lookAt(center);
  camera.updateProjectionMatrix();

  // La sombra se ajusta al tamaño del montaje.
  const lightDir = new THREE.Vector3(-0.55, 1, 0.45).normalize();
  key.position.copy(center).addScaledVector(lightDir, sphere.radius * 6);
  key.target.position.copy(center);
  const s = sphere.radius * 1.6;
  Object.assign(key.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.1, far: sphere.radius * 14 });
  key.shadow.camera.updateProjectionMatrix();
  fill.position.copy(center).add(new THREE.Vector3(5, 2, 3));

  renderer.render(scene, camera);
  return renderer.domElement.toDataURL("image/png");
}

/** @type {{ ready: Promise<void>, render: typeof render }} */
const studio = { ready: loadLabelAssets(), render };
Object.assign(window, { studio });
