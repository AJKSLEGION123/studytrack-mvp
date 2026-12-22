import { HttpError } from "../http.js";
import { hashToken } from "./tokens.js";

/** На Vercel этот заголовок ставит сама платформа, подделать его снаружи нельзя. */
export function clientIp(c) {
  return c.req.header("x-real-ip") ?? c.req.header("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}

/**
 * Счётчик попыток в базе: функций на Vercel много, и память одной ничего не знает о других.
 * Ключ хешируется, чтобы в таблице не лежали email и IP.
 */
export async function limitAttempts(db, { action, key, limit, minutes }) {
  const [row] = await db.query(
    `insert into rate_limits as r (key, hits, resets_at)
     values ($1, 1, now() + make_interval(mins => $2::int))
     on conflict (key) do update set
       hits = case when r.resets_at <= now() then 1 else r.hits + 1 end,
       resets_at = case when r.resets_at <= now() then excluded.resets_at else r.resets_at end
     returning hits, ceil(extract(epoch from resets_at - now()))::int as seconds_left`,
    [hashToken(`${action}:${key}`), minutes]
  );
  if (row.hits > limit) {
    const wait = Math.max(Math.ceil(row.seconds_left / 60), 1);
    throw new HttpError(429, `Слишком много попыток. Попробуйте через ${wait} мин.`, { "Retry-After": String(row.seconds_left) });
  }
}

/** Не считает удачную попытку. */
export async function refundAttempt(db, { action, key }) {
  await db.query("update rate_limits set hits = hits - 1 where key = $1", [hashToken(`${action}:${key}`)]);
}

export async function clearAttempts(db, { action, key }) {
  await db.query("delete from rate_limits where key = $1", [hashToken(`${action}:${key}`)]);
}
