import { Hono } from "hono";
import { passwordError, settingsError } from "../../src/domain/account.js";
import { hashPassword, verifyPassword } from "../auth/passwords.js";
import { limitAttempts } from "../auth/rateLimit.js";
import { closeOtherDevices, revokeAccess } from "../auth/revoke.js";
import { endSession, findUserById, requireUser, toPublicUser } from "../auth/sessions.js";
import { createRecoveryCode, createToken, hashRecoveryCode } from "../auth/tokens.js";
import { assertValid, HttpError, readJson } from "../http.js";
import { isKnownTimeZone } from "../timeZone.js";

export function accountRoutes({ db }) {
  const app = new Hono();
  app.use("*", requireUser(db));

  async function confirmPassword(user, password) {
    await limitAttempts(db, { action: "confirm-password", key: user.id, limit: 10, minutes: 15 });
    const isMatch = typeof password === "string" && (await verifyPassword(password.slice(0, 200), user.password_hash));
    if (!isMatch) throw new HttpError(403, "Неверный текущий пароль.");
  }

  app.patch("/", async (c) => {
    const user = c.get("user");
    const body = await readJson(c);
    const next = { ...toPublicUser(user), ...body };
    assertValid(settingsError(next));
    if (next.timeZone !== user.time_zone && !(await isKnownTimeZone(db, next.timeZone))) {
      throw new HttpError(400, "Неизвестный часовой пояс.");
    }
    await db.query(
      `update users set name = $2, study_group = $3, daily_hours = $4, remind_hours = $5, time_zone = $6 where id = $1`,
      [user.id, next.name.trim(), next.group.trim(), next.dailyHours, next.remindHours, next.timeZone]
    );
    return c.json({ user: toPublicUser(await findUserById(db, user.id)) });
  });

  app.post("/password", async (c) => {
    const user = c.get("user");
    const body = await readJson(c);
    assertValid(passwordError(body.next, user.email));
    await confirmPassword(user, body.current);
    const recoveryCode = createRecoveryCode();
    await db.transaction([
      [
        "update users set password_hash = $2, recovery_hash = $3 where id = $1",
        [user.id, await hashPassword(body.next), hashRecoveryCode(recoveryCode)],
      ],
      ...revokeAccess(user.id, { sessionHash: user.sessionHash, endpoint: body.endpoint }),
    ]);
    return c.json({ user: toPublicUser(await findUserById(db, user.id)), recoveryCode });
  });

  app.post("/recovery-code", async (c) => {
    const user = c.get("user");
    await confirmPassword(user, (await readJson(c)).password);
    const recoveryCode = createRecoveryCode();
    await db.query("update users set recovery_hash = $2 where id = $1", [user.id, hashRecoveryCode(recoveryCode)]);
    return c.json({ recoveryCode });
  });

  app.post("/calendar-link", async (c) => {
    const user = c.get("user");
    await db.query("update users set calendar_token = $2 where id = $1", [user.id, createToken(24)]);
    return c.json({ user: toPublicUser(await findUserById(db, user.id)) });
  });

  app.get("/sessions", async (c) => {
    const user = c.get("user");
    const rows = await db.query(
      `select device, token_hash = $2 as current,
              to_char(last_seen_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "lastSeenAt"
       from sessions where user_id = $1 and expires_at > now()
       order by token_hash = $2 desc, last_seen_at desc`,
      [user.id, user.sessionHash]
    );
    return c.json({ sessions: rows });
  });

  app.delete("/sessions", async (c) => {
    const user = c.get("user");
    const { endpoint } = await readJson(c);
    await db.transaction(closeOtherDevices(user.id, { sessionHash: user.sessionHash, endpoint }));
    return c.json({ ok: true });
  });

  app.delete("/", async (c) => {
    const user = c.get("user");
    await confirmPassword(user, (await readJson(c)).password);
    // Внешний ключ tasks → subjects без каскада, поэтому задания удаляются первыми.
    await db.transaction([
      ["delete from tasks where user_id = $1", [user.id]],
      ["delete from users where id = $1", [user.id]],
    ]);
    await endSession(c, db);
    return c.json({ ok: true });
  });

  return app;
}
