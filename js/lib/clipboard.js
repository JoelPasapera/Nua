// @ts-check

/**
 * @file Copiar al portapapeles.
 * Responsabilidad única: copiar un texto y decir si se pudo.
 */

/**
 * @param {string} text
 * @returns {Promise<boolean>} true si se copió.
 */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Sin permiso o en un contexto no seguro (http): quien llama avisa con otra salida.
    return false;
  }
}
