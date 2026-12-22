import { isTimeZone } from "../src/domain/account.js";

/** Список поясов у Node и Postgres немного разный, а неизвестный базе пояс сломал бы рассылку всем. Поэтому решает база. */
export async function isKnownTimeZone(db, value) {
  if (!isTimeZone(value)) return false;
  return db.query("select now() at time zone $1", [value]).then(
    () => true,
    () => false
  );
}
