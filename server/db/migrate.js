import { readdir, readFile } from "node:fs/promises";

const DIRECTORY = new URL("./migrations/", import.meta.url);

function toStatements(sql) {
  return sql
    .replace(/^\s*--.*$/gm, "")
    .split(/;\s*(?:\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean);
}

/** Применяет ещё не применённые файлы из migrations/ по порядку, каждый в своей транзакции. */
export async function migrate(db) {
  await db.query("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())");
  const applied = new Set((await db.query("select name from schema_migrations")).map((row) => row.name));
  const files = (await readdir(DIRECTORY)).filter((name) => name.endsWith(".sql") && !applied.has(name)).sort();
  for (const name of files) {
    const statements = toStatements(await readFile(new URL(name, DIRECTORY), "utf8"));
    await db.transaction([
      ...statements.map((statement) => [statement]),
      ["insert into schema_migrations (name) values ($1)", [name]],
    ]);
  }
  return files;
}
