import { Hono } from "hono";
import { buildCalendarFile } from "../../src/domain/ics.js";
import { limitAttempts } from "../auth/rateLimit.js";
import { HttpError } from "../http.js";

/** Подписка для Google Календаря, iPhone и Outlook. Они не умеют входить в аккаунт, поэтому доступ даёт секретный адрес. */
export function calendarRoutes({ db, now }) {
  const app = new Hono();
  app.get("/:file{.+\\.ics}", async (c) => {
    const token = c.req.param("file").slice(0, -".ics".length);
    const [user] = await db.query("select id, remind_hours from users where calendar_token = $1", [token]);
    if (!user) throw new HttpError(404, "Календарь не найден. Возможно, ссылку обновили в настройках.");
    await limitAttempts(db, { action: "calendar", key: user.id, limit: 60, minutes: 60 });
    const rows = await db.query(
      `select t.id, t.title, s.name as subject, t.estimated_hours::float8 as "estimatedHours", t.url, t.notes, t.remind,
              (extract(epoch from t.deadline at time zone u.time_zone) * 1000)::float8 as deadline_ms
       from tasks t join subjects s on s.user_id = t.user_id and s.id = t.subject_id join users u on u.id = t.user_id
       where t.user_id = $1 and t.status <> 'DONE' order by t.deadline desc limit 500`,
      [user.id]
    );
    const tasks = rows.map(({ deadline_ms, ...task }) => ({ ...task, deadlineAt: new Date(deadline_ms) }));
    return c.body(buildCalendarFile(tasks, { remindHours: user.remind_hours, now: now() }), 200, {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="studytrack.ics"',
    });
  });
  return app;
}
