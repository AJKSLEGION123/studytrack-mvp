import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { HttpError } from "../http.js";
import { createToken, hashToken } from "./tokens.js";

const DAYS = 30;
const MAX_AGE = DAYS * 24 * 3600;

const USER_COLUMNS = `
  u.id, u.email, u.name, u.study_group, u.password_hash, u.time_zone, u.daily_hours::float8 as daily_hours,
  u.remind_hours, u.calendar_token, u.telegram_chat_id is not null as telegram_connected, u.telegram_name`;

function cookieOptions(c) {
  const secure = isHttps(c);
  return { name: secure ? "__Host-studytrack" : "studytrack", options: { path: "/", httpOnly: true, sameSite: "Lax", secure } };
}

function isHttps(c) {
  return new URL(c.req.url).protocol === "https:" || c.req.header("x-forwarded-proto") === "https";
}

// Порядок важен: Android называет себя и Linux, а Edge и Яндекс Браузер ещё и Chrome с Safari.
const SYSTEMS = [["Android"], ["iPhone"], ["iPad"], ["Windows"], ["Mac OS", "macOS"], ["Linux"]];
const BROWSERS = [
  ["YaBrowser", "Яндекс Браузер"],
  ["Edg", "Edge"],
  ["OPR", "Opera"],
  ["SamsungBrowser", "Samsung Internet"],
  ["Firefox"],
  ["FxiOS", "Firefox"],
  ["CriOS", "Chrome"],
  ["Chrome"],
  ["Safari"],
];

export function describeDevice(userAgent = "") {
  const nameFrom = (list) => {
    const [mark, name = mark] = list.find(([part]) => userAgent.includes(part)) ?? [];
    return name;
  };
  return [nameFrom(BROWSERS), nameFrom(SYSTEMS)].filter(Boolean).join(", ") || "Неизвестное устройство";
}

function writeCookie(c, token) {
  const { name, options } = cookieOptions(c);
  setCookie(c, name, token, { ...options, maxAge: MAX_AGE });
}

export async function startSession(c, db, userId) {
  const token = createToken();
  await db.query(
    `insert into sessions (token_hash, user_id, device, expires_at) values ($1, $2, $3, now() + interval '${DAYS} days')`,
    [hashToken(token), userId, describeDevice(c.req.header("user-agent"))]
  );
  writeCookie(c, token);
}

export async function endSession(c, db) {
  const { name, options } = cookieOptions(c);
  const token = getCookie(c, name);
  if (token) await db.query("delete from sessions where token_hash = $1", [hashToken(token)]);
  deleteCookie(c, name, options);
}

/** Находит пользователя по cookie. Активная сессия продлевается раз в сутки. */
export async function findSessionUser(c, db) {
  const token = getCookie(c, cookieOptions(c).name);
  if (!token) return null;
  const tokenHash = hashToken(token);
  const [row] = await db.query(
    `select ${USER_COLUMNS}, s.last_seen_at < now() - interval '1 day' as stale
     from sessions s join users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [tokenHash]
  );
  if (!row) return null;
  if (row.stale) {
    await db.query(
      `update sessions set last_seen_at = now(), expires_at = now() + interval '${DAYS} days' where token_hash = $1`,
      [tokenHash]
    );
    writeCookie(c, token);
  }
  return { ...row, sessionHash: tokenHash };
}

/**
 * Пускает только вошедших. Вкладка сообщает, чьи данные показывает: если в соседней вкладке вошёл
 * другой человек, cookie уже его, и без этой проверки правки попали бы в чужой аккаунт.
 */
export function requireUser(db) {
  return async (c, next) => {
    const user = await findSessionUser(c, db);
    const shownUser = c.req.header("x-studytrack-user");
    if (!user || (shownUser && shownUser !== user.id)) throw new HttpError(401, "Войдите в аккаунт.");
    c.set("user", user);
    await next();
  };
}

export async function findUserById(db, id) {
  const [row] = await db.query(`select ${USER_COLUMNS} from users u where u.id = $1`, [id]);
  return row;
}

export function toPublicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    group: user.study_group,
    timeZone: user.time_zone,
    dailyHours: user.daily_hours,
    remindHours: user.remind_hours,
    telegram: { connected: user.telegram_connected, name: user.telegram_name },
    calendarPath: `/api/calendar/${user.calendar_token}.ics`,
  };
}
