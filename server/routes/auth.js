import { Hono } from "hono";
import { emailError, nameError, normalizeEmail, passwordError } from "../../src/domain/account.js";
import { hashPassword, verifyAgainstDecoy, verifyPassword } from "../auth/passwords.js";
import { clearAttempts, clientIp, limitAttempts, refundAttempt } from "../auth/rateLimit.js";
import { revokeAccess } from "../auth/revoke.js";
import { endSession, findSessionUser, findUserById, startSession, toPublicUser } from "../auth/sessions.js";
import { createRecoveryCode, createToken, hashRecoveryCode } from "../auth/tokens.js";
import { assertValid, HttpError, readJson } from "../http.js";
import { isKnownTimeZone } from "../timeZone.js";

const DEFAULT_TIME_ZONE = "Asia/Almaty";

export function authRoutes({ db, features }) {
  const app = new Hono();

  app.get("/session", async (c) => {
    const user = await findSessionUser(c, db);
    return c.json({ user: user && toPublicUser(user), features });
  });

  app.post("/register", async (c) => {
    const body = await readJson(c);
    const email = normalizeEmail(body.email);
    assertValid(nameError(body.name) || emailError(email) || passwordError(body.password, email));
    // Группа в колледже сидит за одним IP, поэтому лимит на регистрацию мягкий.
    await limitAttempts(db, { action: "register", key: clientIp(c), limit: 40, minutes: 60 });

    const recoveryCode = createRecoveryCode();
    const [created] = await db.query(
      `insert into users (email, name, password_hash, recovery_hash, time_zone, calendar_token)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (email) do nothing returning id`,
      [
        email,
        body.name.trim(),
        await hashPassword(body.password),
        hashRecoveryCode(recoveryCode),
        (await isKnownTimeZone(db, body.timeZone)) ? body.timeZone : DEFAULT_TIME_ZONE,
        createToken(24),
      ]
    );
    if (!created) throw new HttpError(409, "Аккаунт с таким email уже есть. Войдите или восстановите пароль.");
    await startSession(c, db, created.id);
    return c.json({ user: toPublicUser(await findUserById(db, created.id)), recoveryCode }, 201);
  });

  app.post("/login", async (c) => {
    const body = await readJson(c);
    const email = normalizeEmail(body.email);
    const password = typeof body.password === "string" ? body.password.slice(0, 200) : "";
    const attempts = { action: "login", key: `${email}|${clientIp(c)}` };
    // Общий счётчик на IP считает только неудачи: за одним адресом сидит вся группа.
    const sharedAttempts = { action: "login-ip", key: clientIp(c) };
    await limitAttempts(db, { ...sharedAttempts, limit: 200, minutes: 15 });
    await limitAttempts(db, { ...attempts, limit: 10, minutes: 15 });

    const [found] = await db.query("select id, password_hash from users where email = $1", [email]);
    const isMatch = found ? await verifyPassword(password, found.password_hash) : await verifyAgainstDecoy(password);
    if (!isMatch) throw new HttpError(401, "Неверный email или пароль.");

    await clearAttempts(db, attempts);
    await refundAttempt(db, sharedAttempts);
    await startSession(c, db, found.id);
    return c.json({ user: toPublicUser(await findUserById(db, found.id)) });
  });

  app.post("/logout", async (c) => {
    await endSession(c, db);
    return c.json({ ok: true });
  });

  app.post("/recover", async (c) => {
    const body = await readJson(c);
    const email = normalizeEmail(body.email);
    assertValid(emailError(email) || passwordError(body.password, email));
    await limitAttempts(db, { action: "recover-ip", key: clientIp(c), limit: 100, minutes: 15 });
    await limitAttempts(db, { action: "recover", key: `${email}|${clientIp(c)}`, limit: 10, minutes: 15 });

    const recoveryCode = createRecoveryCode();
    const passwordHash = await hashPassword(body.password);
    const [updated] = await db.query(
      `update users set password_hash = $3, recovery_hash = $4
       where email = $1 and recovery_hash = $2 returning id`,
      [email, hashRecoveryCode(body.code ?? ""), passwordHash, hashRecoveryCode(recoveryCode)]
    );
    if (!updated) throw new HttpError(400, "Email или код восстановления не подходит.");
    await db.transaction(revokeAccess(updated.id));
    await startSession(c, db, updated.id);
    return c.json({ user: toPublicUser(await findUserById(db, updated.id)), recoveryCode });
  });

  return app;
}
