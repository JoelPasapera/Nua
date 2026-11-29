// @ts-check

/**
 * @file Cabeceras de seguridad de las páginas que sirven las funciones.
 * Responsabilidad única: repetir para las respuestas de functions/ la política
 * que _headers aplica a los archivos estáticos (Cloudflare Pages no aplica
 * _headers a las funciones). Una prueba verifica que ambas coinciden.
 */

/** Misma política de contenido (CSP) que la línea "Content-Security-Policy" de _headers. */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self' https://api.github.com blob:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

/**
 * Cabeceras de una página HTML de la tienda.
 * @param {number} maxAgeSeconds  Caché en el navegador y en Cloudflare.
 * @returns {Record<string, string>}
 */
export function htmlHeaders(maxAgeSeconds) {
  return {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": `public, max-age=${maxAgeSeconds}`,
    "Content-Security-Policy": CONTENT_SECURITY_POLICY,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "Cross-Origin-Opener-Policy": "same-origin",
  };
}
