// @ts-check

/**
 * @file Herramientas externas con las que se contrastan los archivos generados.
 * Responsabilidad única: decir si una herramienta está instalada, para que la
 * prueba que la necesita se salte con un motivo claro en vez de fallar.
 *
 * El programa no depende de ninguna: son un segundo par de ojos (¿abre
 * openpyxl el Excel?, ¿da qpdf el PDF por bueno?). En la comprobación
 * automática de GitHub están todas instaladas (.github/workflows/pruebas.yml).
 */

import { execFileSync } from "node:child_process";

/**
 * ¿Se puede ejecutar este programa?
 * @param {string} command
 * @param {readonly string[]} args  Argumentos con los que responde sin hacer nada (p. ej. "--version").
 * @returns {boolean}
 */
function runs(command, args) {
  try {
    execFileSync(command, [...args], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/**
 * ¿Tiene Python este módulo instalado?
 * @param {string} moduleName
 * @returns {boolean}
 */
function hasPythonModule(moduleName) {
  return runs("python3", ["-c", `import ${moduleName}`]);
}

/** Lo que hay instalado en este equipo. Se mira una sola vez, al cargar el módulo. */
export const TOOLS = Object.freeze({
  python: runs("python3", ["--version"]),
  openpyxl: hasPythonModule("openpyxl"),
  pypdf: hasPythonModule("pypdf"),
  qpdf: runs("qpdf", ["--version"]),
  git: runs("git", ["--version"]),
});

/**
 * Opción `skip` de node:test para una prueba que necesita herramientas externas.
 *
 * En un equipo cualquiera, si falta alguna, la prueba se salta y lo dice. En la
 * comprobación automática (NUA_REQUIRE_TOOLS=1) no se salta nada: si falta una
 * herramienta es que la instalación falló, y eso tiene que verse.
 * @param {...keyof typeof TOOLS} needed
 * @returns {string | false}  El motivo por el que se salta, o false si están todas.
 */
export function skipWithout(...needed) {
  const missing = needed.filter((tool) => !TOOLS[tool]);
  if (missing.length === 0) {
    return false;
  }
  if (process.env.NUA_REQUIRE_TOOLS === "1") {
    throw new Error(`Falta ${missing.join(", ")}: la comprobación automática necesita todas las herramientas instaladas.`);
  }
  return `falta ${missing.join(", ")} en este equipo`;
}
