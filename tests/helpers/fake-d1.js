// @ts-check

/**
 * @file Cloudflare D1 imitado con SQLite en memoria (node:sqlite), con la misma
 * interfaz que usan server/db.js y sus módulos. Solo para pruebas.
 */

import { DatabaseSync } from "node:sqlite";

/**
 * @returns {import("../../server/db.js").D1Database}
 */
export function fakeD1() {
  const db = new DatabaseSync(":memory:");
  /** @param {string} sql */
  const prepare = (sql) => {
    /** @type {any[]} */
    let values = [];
    const statement = {
      bind: (/** @type {any[]} */ ...args) => {
        values = args;
        return statement;
      },
      first: async () => /** @type {any} */ (db.prepare(sql).get(...values) ?? null),
      all: async () => ({ results: /** @type {any[]} */ (db.prepare(sql).all(...values)) }),
      run: async () => db.prepare(sql).run(...values),
    };
    return statement;
  };
  return {
    prepare,
    batch: async (statements) => {
      /** @type {Array<{ results: Array<Record<string, unknown>> }>} */
      const outcomes = [];
      for (const statement of statements) {
        // all() también ejecuta las sentencias que no devuelven filas.
        outcomes.push(await statement.all());
      }
      return outcomes;
    },
  };
}
