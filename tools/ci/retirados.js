// @ts-check

/**
 * @file Primer paso de la comprobación automática: ¿quedan archivos de versiones anteriores?
 * Responsabilidad única: avisar, con palabras claras, si en la carpeta hay
 * archivos del programa que ya no existen (js/admin/github/retired-files.js).
 *
 * Quedan sueltos cuando se actualiza descomprimiendo la versión nueva encima.
 * La tienda no los usa, pero las comprobaciones de tipos y las pruebas los
 * encuentran y fallan por ellos con mensajes que no explican nada. Este paso
 * lo dice antes y dice cómo se arregla.
 *
 * Uso: node tools/ci/retirados.js
 */

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { RETIRED_FILES } from "../../js/admin/github/retired-files.js";

const root = new URL("../../", import.meta.url);
const left = RETIRED_FILES.filter((path) => existsSync(fileURLToPath(new URL(path, root))));

if (left.length === 0) {
  console.log("Sin archivos de versiones anteriores.");
} else {
  console.error("Quedan archivos de versiones anteriores del programa, que ya no se usan:");
  for (const path of left) {
    console.error(`  - ${path}`);
  }
  console.error("");
  console.error("Cómo se arregla: abre el panel de la tienda (/admin) y pulsa «Publicar en la tienda».");
  console.error("El panel los retira en esa publicación; siguen en el historial de GitHub.");
  process.exitCode = 1;
}
