// @ts-check

/**
 * @file Cola de tareas para los ratos libres.
 * Responsabilidad única: ejecutar tareas pequeñas, de una en una, cuando el
 * navegador no tiene nada más urgente que hacer (pintar la página, responder
 * a un toque).
 *
 * Sirve para trabajo que mejora lo que se ve pero no corre prisa, como mirar
 * el borde de cada foto para pintarle el fondo: hecho de golpe al arrancar,
 * retrasa el momento en que la tienda responde; repartido en los ratos libres,
 * nadie lo nota.
 *
 * Usa requestIdleCallback, que avisa de cuánto tiempo libre queda. Donde no
 * existe (Safari), hace una tarea por turno con setTimeout, dejando que el
 * navegador pinte y atienda entre una y otra.
 */

/**
 * Un turno libre: dice cuánto tiempo queda antes de devolver el control.
 * @typedef {Object} IdleTurn
 * @property {() => number} timeRemaining  Milisegundos que quedan.
 */

/**
 * Pide un turno libre. Lo que haga falta para pedirlo depende del navegador;
 * en las pruebas se sustituye por uno que se controla a mano.
 * @typedef {(run: (turn: IdleTurn) => void) => void} IdleScheduler
 */

/**
 * @typedef {Object} IdleQueue
 * @property {(task: () => void) => void} push  Añade una tarea; se ejecutará en un rato libre, después de las que ya esperan.
 * @property {() => number} size                Tareas que esperan.
 */

/**
 * Si el navegador no encuentra un rato libre en este tiempo (ms), la tarea se
 * ejecuta igualmente: una página muy ocupada no debe dejarla sin hacer.
 */
const MAX_WAIT_MS = 2000;

/** Sin requestIdleCallback no se sabe cuánto tiempo queda: una sola tarea por turno. */
const ONE_TASK_ONLY = Object.freeze({ timeRemaining: () => 0 });

/**
 * El planificador del navegador: requestIdleCallback o, donde no existe, setTimeout.
 * @type {IdleScheduler}
 */
function browserScheduler(run) {
  if (typeof requestIdleCallback === "function") {
    requestIdleCallback(run, { timeout: MAX_WAIT_MS });
  } else {
    setTimeout(() => run(ONE_TASK_ONLY), 0);
  }
}

/**
 * Crea una cola de tareas para los ratos libres.
 * @param {IdleScheduler} [schedule]  Cómo se pide un turno; por defecto, el del navegador.
 * @returns {IdleQueue}
 */
export function createIdleQueue(schedule = browserScheduler) {
  /** @type {Array<() => void>} */
  const tasks = [];
  /** true mientras hay un turno pedido: no se pide otro hasta que llegue. */
  let waitingForTurn = false;

  /**
   * Un turno libre: hace al menos una tarea y sigue mientras quede tiempo.
   * @param {IdleTurn} turn
   * @returns {void}
   */
  function runTurn(turn) {
    waitingForTurn = false;
    let done = 0;
    while (tasks.length > 0 && (done === 0 || turn.timeRemaining() > 0)) {
      const task = /** @type {() => void} */ (tasks.shift());
      done += 1;
      try {
        task();
      } catch (error) {
        // Una tarea que falla no detiene las demás.
        console.error(error);
      }
    }
    requestTurn();
  }

  /** Pide un turno si hay tareas y aún no hay ninguno pedido. */
  function requestTurn() {
    if (tasks.length === 0 || waitingForTurn) {
      return;
    }
    waitingForTurn = true;
    schedule(runTurn);
  }

  return {
    push(task) {
      tasks.push(task);
      requestTurn();
    },
    size() {
      return tasks.length;
    },
  };
}
