import { Hono } from "hono";
import { requireUser } from "../auth/sessions.js";
import { createToken } from "../auth/tokens.js";
import { HttpError, readJson } from "../http.js";

/** Ссылка на задания предмета. По ней видны только общие поля: без заметок, оценок и потраченного времени. */
export function shareRoutes({ db }) {
  const app = new Hono();
  const auth = requireUser(db);

  app.get("/", auth, async (c) => {
    const shares = await db.query(`select token, subject_id as "subjectId" from shares where user_id = $1`, [c.get("user").id]);
    return c.json({ shares });
  });

  app.post("/", auth, async (c) => {
    const { subjectId } = await readJson(c);
    const [share] = await db.query(
      `insert into shares (token, user_id, subject_id)
       select $1, s.user_id, s.id from subjects s where s.user_id = $2 and s.id = $3
       on conflict (user_id, subject_id) do update set subject_id = excluded.subject_id
       returning token, subject_id as "subjectId"`,
      [createToken(16), c.get("user").id, String(subjectId ?? "")]
    );
    if (!share) throw new HttpError(404, "Предмет ещё не сохранён на сервере. Попробуйте через несколько секунд.");
    return c.json({ share }, 201);
  });

  app.delete("/:token", auth, async (c) => {
    await db.query("delete from shares where token = $1 and user_id = $2", [c.req.param("token"), c.get("user").id]);
    return c.json({ ok: true });
  });

  app.get("/:token", async (c) => {
    const token = c.req.param("token");
    const [share] = await db.query(
      `select u.name as author, s.name as subject, s.color
       from shares x join users u on u.id = x.user_id join subjects s on s.user_id = x.user_id and s.id = x.subject_id
       where x.token = $1`,
      [token]
    );
    if (!share) throw new HttpError(404, "Ссылка не работает: её отключили или она скопирована не полностью.");
    const tasks = await db.query(
      `select t.id, t.title, to_char(t.deadline, 'YYYY-MM-DD"T"HH24:MI') as deadline,
              t.estimated_hours::float8 as "estimatedHours", t.url
       from shares x join users u on u.id = x.user_id join tasks t on t.user_id = x.user_id and t.subject_id = x.subject_id
       where x.token = $1 and t.deadline > (now() at time zone u.time_zone)
       order by t.deadline limit 100`,
      [token]
    );
    return c.json({ ...share, tasks });
  });

  return app;
}
