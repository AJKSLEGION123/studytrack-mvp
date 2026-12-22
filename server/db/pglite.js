import { PGlite } from "@electric-sql/pglite";

/** Настоящий Postgres внутри Node: для тестов и `npm run dev`, без Docker и без доступа к боевой базе. */
export async function createLocalDatabase(directory) {
  const pg = await PGlite.create(directory);
  return {
    query: async (text, params = []) => (await pg.query(text, params)).rows,
    transaction: (queries) =>
      pg.transaction(async (tx) => {
        const results = [];
        for (const [text, params = []] of queries) results.push((await tx.query(text, params)).rows);
        return results;
      }),
    close: () => pg.close(),
  };
}
