import { Hono } from "hono";
import { HttpError, rejectForeignOrigin } from "./http.js";
import { accountRoutes } from "./routes/account.js";
import { authRoutes } from "./routes/auth.js";
import { calendarRoutes } from "./routes/calendar.js";
import { plannerRoutes } from "./routes/planner.js";
import { pushRoutes, telegramRoutes } from "./routes/reminders.js";
import { shareRoutes } from "./routes/shares.js";

/**
 * Собирает API. Все внешние зависимости приходят аргументами, поэтому тесты запускают
 * то же приложение с локальным Postgres и поддельной отправкой.
 */
export function createApp({ db, push = null, telegram = null, now = () => new Date() }) {
  const features = { pushKey: push?.publicKey ?? null, telegram: Boolean(telegram) };
  const context = { db, push, telegram, now, features };
  const app = new Hono().basePath("/api");

  app.use("*", async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });
  app.use("*", rejectForeignOrigin);

  app.get("/health", async (c) => {
    const database = await db.query("select 1").then(
      () => true,
      () => false
    );
    return c.json({ ok: database, database }, database ? 200 : 503);
  });
  app.route("/auth", authRoutes(context));
  app.route("/account", accountRoutes(context));
  app.route("/planner", plannerRoutes(context));
  app.route("/shares", shareRoutes(context));
  app.route("/calendar", calendarRoutes(context));
  app.route("/push", pushRoutes(context));
  app.route("/telegram", telegramRoutes(context));

  app.notFound((c) => c.json({ error: "Такого адреса в API нет." }, 404));
  app.onError((error, c) => {
    if (error instanceof HttpError) return c.json({ error: error.message }, error.status, error.headers);
    // Классы 22 и 23 — данные не прошли проверку в самой базе. Повторять такой запрос бесполезно.
    if (/^2[23]/.test(error.code ?? "")) {
      return c.json({ error: "Эти данные не удалось сохранить. Проверьте последние изменения." }, 400);
    }
    // В адресе бывают секретные ссылки, а в деталях ошибки базы — email.
    console.error(c.req.method, c.req.path.replace(/[\w-]{16,}/g, "***"), error.code ?? "", error.stack);
    return c.json({ error: "Ошибка на сервере, изменения не сохранены. Попробуйте ещё раз." }, 500);
  });
  return app;
}
