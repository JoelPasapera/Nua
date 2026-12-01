// @ts-check

/**
 * @file La marca del dueño en su navegador.
 * Responsabilidad única: decir bajo qué clave guarda el panel la conexión con
 * GitHub de quien publica. El panel la usa para guardar y leer esa conexión
 * (js/admin/github/github-config.js); la tienda solo mira si existe, para no
 * contar como visitas las del propio dueño (js/ui/visit-counter.js).
 */

/** Clave de localStorage de la conexión con GitHub del panel. */
export const OWNER_STORAGE_KEY = "nua:admin:github";
