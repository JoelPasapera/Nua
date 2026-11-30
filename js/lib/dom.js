// @ts-check

/**
 * @file Utilidades mínimas de DOM.
 * Responsabilidad única: crear elementos de forma declarativa y segura, y buscar
 * nodos con comprobación de tipo.
 *
 * `el()` nunca usa innerHTML con datos: el texto entra por textContent, así que el
 * contenido del catálogo no puede inyectar HTML.
 */

/**
 * @typedef {Object} ElementProps
 * @property {string} [className]
 * @property {string} [text]                          textContent del elemento.
 * @property {Record<string, string | number | boolean | null | undefined>} [attrs]
 *   Atributos. `false`, `null` y `undefined` los omiten; `true` los deja vacíos.
 * @property {Record<string, string>} [dataset]
 * @property {Record<string, string>} [styles]
 *   Propiedades CSS ("--swatch", "inline-size"). Se fijan con style.setProperty
 *   (CSSOM) y no con el atributo style, que la política de seguridad (CSP) bloquea.
 * @property {Partial<Record<keyof HTMLElementEventMap, EventListener>>} [on]
 */

/** @typedef {Node | string | null | undefined | false} Child */

/**
 * Crea un elemento HTML.
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {ElementProps} [props]
 * @param {Child[]} [children]
 * @returns {HTMLElementTagNameMap[K]}
 */
export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);

  if (props.className !== undefined) {
    node.className = props.className;
  }

  if (props.text !== undefined) {
    node.textContent = props.text;
  }

  if (props.attrs !== undefined) {
    for (const [name, value] of Object.entries(props.attrs)) {
      setAttribute(node, name, value);
    }
  }

  if (props.dataset !== undefined) {
    for (const [name, value] of Object.entries(props.dataset)) {
      node.dataset[name] = value;
    }
  }

  if (props.styles !== undefined) {
    for (const [name, value] of Object.entries(props.styles)) {
      node.style.setProperty(name, value);
    }
  }

  if (props.on !== undefined) {
    for (const [type, listener] of Object.entries(props.on)) {
      if (listener !== undefined) {
        node.addEventListener(type, listener);
      }
    }
  }

  appendChildren(node, children);
  return node;
}

/**
 * @param {Element} node
 * @param {string} name
 * @param {string | number | boolean | null | undefined} value
 * @returns {void}
 */
function setAttribute(node, name, value) {
  if (value === false || value === null || value === undefined) {
    return;
  }

  if (value === true) {
    node.setAttribute(name, "");
    return;
  }

  node.setAttribute(name, String(value));
}

/**
 * Añade hijos ignorando los valores vacíos (útil para hijos condicionales).
 * @param {Node} parent
 * @param {Child[]} children
 * @returns {void}
 */
export function appendChildren(parent, children) {
  for (const child of children) {
    if (child === null || child === undefined || child === false) {
      continue;
    }
    parent.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
  }
}

/**
 * Busca un elemento y comprueba su clase. Lanza si falta: se usa para piezas
 * imprescindibles del index.html, donde un fallo debe verse durante el desarrollo.
 * @template {Element} T
 * @param {string} selector
 * @param {new (...args: any[]) => T} type
 * @param {ParentNode} [root]
 * @returns {T}
 */
export function requireElement(selector, type, root = document) {
  const found = root.querySelector(selector);
  if (!(found instanceof type)) {
    throw new Error(`Falta el elemento ${selector} (${type.name}) en el documento.`);
  }
  return found;
}

/**
 * Como requireElement, pero devuelve null en lugar de lanzar.
 * @template {Element} T
 * @param {string} selector
 * @param {new (...args: any[]) => T} type
 * @param {ParentNode} [root]
 * @returns {T | null}
 */
export function findElement(selector, type, root = document) {
  const found = root.querySelector(selector);
  return found instanceof type ? found : null;
}

/**
 * ¿Es un clic corriente (botón principal, sin teclas)? Los demás —Ctrl o Cmd
 * para abrir en otra pestaña, Shift, botón central— son del navegador: un
 * enlace que los intercepta deja de comportarse como un enlace.
 * @param {MouseEvent} event
 * @returns {boolean}
 */
export function isPlainClick(event) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/**
 * Sustituye todos los hijos de un nodo.
 * @param {Element} parent
 * @param {Child[]} children
 * @returns {void}
 */
export function replaceChildren(parent, children) {
  parent.replaceChildren();
  appendChildren(parent, children);
}
