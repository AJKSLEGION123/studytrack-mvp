import { Hono } from "hono";
import { formatDateRu, formatDeadlineCountdown } from "../../src/domain/planner.js";
import { limitAttempts } from "../auth/rateLimit.js";
import { requireUser } from "../auth/sessions.js";
import { createToken, hashToken } from "../auth/tokens.js";
import { HttpError, readJson } from "../http.js";
import { isPushEndpoint } from "../reminders/push.js";

const MAX_DEVICES = 10;
const PUSH_KEY = /^[A-Za-z0-9_-]{16,200}={0,2}$/;

export function pushRoutes({ db, push }) {
  const app = new Hono();
  app.use("*", requireUser(db), async (_c, next) => {
    if (!push) throw new HttpError(503, "Уведомления в браузере пока не настроены на сервере.");
    await next();
  });

  app.post("/subscriptions", async (c) => {
    const { endpoint, keys } = await readJson(c);
    if (!isPushEndpoint(endpoint) || !PUSH_KEY.test(keys?.p256dh ?? "") || !PUSH_KEY.test(keys?.auth ?? "")) {
      throw new HttpError(400, "Браузер прислал неизвестный адрес для уведомлений.");
    }
    const userId = c.get("user").id;
    await db.query(
      `insert into push_subscriptions (endpoint, user_id, p256dh, auth) values ($1, $2, $3, $4)
       on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
      [endpoint, userId, keys.p256dh, keys.auth]
    );
    await db.query(
      `delete from push_subscriptions where user_id = $1 and endpoint not in (
         select endpoint from push_subscriptions where user_id = $1 order by created_at desc limit ${MAX_DEVICES})`,
      [userId]
    );
    return c.json({ ok: true }, 201);
  });

  app.delete("/subscriptions", async (c) => {
    const { endpoint } = await readJson(c);
    await db.query("delete from push_subscriptions where endpoint = $1 and user_id = $2", [
      String(endpoint ?? ""),
      c.get("user").id,
    ]);
    return c.json({ ok: true });
  });

  app.post("/test", async (c) => {
    const { id } = c.get("user");
    await limitAttempts(db, { action: "push-test", key: id, limit: 5, minutes: 10 });
    const devices = await push.sendToUser(db, id, {
      title: "StudyTrack на связи",
      body: "Так будут выглядеть напоминания о сроках.",
      url: "/app/settings",
    });
    if (!devices) throw new HttpError(409, "Уведомление не доставлено. Выключите напоминания и включите снова.");
    return c.json({ devices });
  });

  return app;
}

const HELP = "Команды:\n/tasks — ближайшие сроки\n/stop — отключить напоминания";
const NOT_LINKED = "Этот чат не связан с аккаунтом. Откройте настройки StudyTrack и нажмите «Подключить Telegram».";

export function telegramRoutes({ db, telegram, now }) {
  const app = new Hono();
  const auth = requireUser(db);

  app.use("*", async (_c, next) => {
    if (!telegram) throw new HttpError(503, "Telegram-бот пока не подключён.");
    await next();
  });

  app.post("/link", auth, async (c) => {
    const token = createToken(24);
    await db.query(
      "insert into telegram_links (token_hash, user_id, expires_at) values ($1, $2, now() + interval '15 minutes')",
      [hashToken(token), c.get("user").id]
    );
    return c.json({ url: `https://t.me/${await telegram.getUsername()}?start=${token}` }, 201);
  });

  app.delete("/link", auth, async (c) => {
    await db.query("update users set telegram_chat_id = null, telegram_name = '' where id = $1", [c.get("user").id]);
    return c.json({ ok: true });
  });

  async function connect(chatId, sender, token) {
    const [link] = await db.query(
      "delete from telegram_links where token_hash = $1 and expires_at > now() returning user_id",
      [hashToken(token)]
    );
    if (!link) return "Ссылка устарела. Откройте настройки StudyTrack и нажмите «Подключить Telegram» ещё раз.";
    const [linked] = await db.query("select id from users where telegram_chat_id = $1 and id <> $2", [chatId, link.user_id]);
    if (linked) return "Этот чат уже связан с другим аккаунтом StudyTrack. Отправьте /stop и подключите бота заново.";
    const name = sender?.username ? `@${sender.username}` : String(sender?.first_name ?? "").slice(0, 60);
    const [user] = await db.query("update users set telegram_chat_id = $1, telegram_name = $2 where id = $3 returning name", [
      chatId,
      name,
      link.user_id,
    ]);
    return `Готово, сюда будут приходить напоминания аккаунта «${user.name}». Если он не ваш, отправьте /stop.\n\n${HELP}`;
  }

  async function listTasks(chatId) {
    const rows = await db.query(
      `select t.title, s.name as subject, to_char(t.deadline, 'YYYY-MM-DD"T"HH24:MI') as deadline,
              (extract(epoch from t.deadline at time zone u.time_zone) * 1000)::float8 as deadline_ms
       from users u
       join tasks t on t.user_id = u.id
       join subjects s on s.user_id = t.user_id and s.id = t.subject_id
       where u.telegram_chat_id = $1 and t.status <> 'DONE' order by t.deadline limit 10`,
      [chatId]
    );
    if (!rows.length) return "Несданных заданий нет.";
    return rows
      .map((row) => {
        const left = formatDeadlineCountdown(row.deadline_ms, now());
        return `${row.title} (${row.subject})\n${formatDateRu(row.deadline)}, ${left}`;
      })
      .join("\n\n");
  }

  async function answer(message) {
    const chatId = message.chat.id;
    const [command, argument = ""] = message.text.trim().split(/\s+/);
    if (command === "/start" && argument) return connect(chatId, message.from, argument);

    const [user] = await db.query("select id from users where telegram_chat_id = $1", [chatId]);
    if (!user) return NOT_LINKED;
    if (command === "/tasks") return listTasks(chatId);
    if (command === "/stop") {
      await db.query("update users set telegram_chat_id = null, telegram_name = '' where id = $1", [user.id]);
      return "Напоминания отключены. Подключить снова можно в настройках StudyTrack.";
    }
    return HELP;
  }

  app.post("/webhook", async (c) => {
    if (!telegram.isWebhookRequest(c.req.header("x-telegram-bot-api-secret-token"))) throw new HttpError(401, "Нет доступа.");
    const { message } = await readJson(c);
    if (message?.chat?.type === "private" && typeof message.text === "string") {
      await telegram.sendMessage(message.chat.id, await answer(message));
    }
    return c.json({ ok: true });
  });

  return app;
}
