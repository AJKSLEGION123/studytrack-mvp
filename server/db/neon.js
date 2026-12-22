import { neon } from "@neondatabase/serverless";

/**
 * База в проде. Интерфейс из двух методов одинаков для Neon и PGlite:
 * query(text, params) → строки, transaction([[text, params], …]) → массив наборов строк.
 */
export function createNeonDatabase(connectionString) {
  const sql = neon(connectionString);
  return {
    query: (text, params = []) => sql.query(text, params),
    transaction: (queries) => sql.transaction(queries.map(([text, params = []]) => sql.query(text, params))),
  };
}
