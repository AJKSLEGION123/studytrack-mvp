import test, { before } from "node:test";
import assert from "node:assert/strict";
import { describeDevice } from "../server/auth/sessions.js";
import { hashPassword, verifyPassword } from "../server/auth/passwords.js";
import { createClient, createTask, createTestApp, createTestDatabase, PASSWORD, registerClient } from "./helpers/api.mjs";

let db;
let app;
before(async () => {
  db = await createTestDatabase();
  app = createTestApp(db);
});

test("passwords are stored as salted scrypt hashes", async () => {
  const [first, second] = [await hashPassword(PASSWORD), await hashPassword(PASSWORD)];
  assert.notEqual(first, second);
  assert.match(first, /^scrypt\$32768\$8\$3\$/);
  assert.equal(await verifyPassword(PASSWORD, first), true);
  assert.equal(await verifyPassword(`${PASSWORD}!`, first), false);
});

test("registration opens a session with a protected cookie and hides secrets", async () => {
  const client = createClient(app);
  const account = { name: " Павел ", email: "Pavel@Example.com", password: PASSWORD, timeZone: "Europe/Moscow" };
  const { status, body, headers } = await client.post("/api/auth/register", account);
  assert.equal(status, 201);
  assert.match(body.recoveryCode, /^([A-HJKMNP-Z2-9]{5}-){3}[A-HJKMNP-Z2-9]{5}$/);
  assert.deepEqual([body.user.email, body.user.name, body.user.timeZone], ["pavel@example.com", "Павел", "Europe/Moscow"]);
  assert.equal(JSON.stringify(body).includes("scrypt"), false);

  const [cookie] = headers.getSetCookie();
  for (const flag of ["__Host-studytrack=", "HttpOnly", "Secure", "SameSite=Lax", "Path=/"]) assert.ok(cookie.includes(flag), flag);

  const [row] = await db.query("select password_hash, recovery_hash from users where email = 'pavel@example.com'");
  assert.equal(row.password_hash.includes(PASSWORD), false);
  assert.equal(row.recovery_hash.includes(body.recoveryCode), false);
  const [session] = await db.query("select token_hash from sessions limit 1");
  assert.notEqual(session.token_hash, client.cookies.get("__Host-studytrack"), "в базе лежит только хеш токена");

  assert.equal((await client.get("/api/auth/session")).body.user.email, "pavel@example.com");
  assert.equal((await createClient(app).get("/api/auth/session")).body.user, null);
});

test("registration rejects bad fields and a taken email in any letter case", async () => {
  await registerClient(app, "taken@example.com");
  const client = createClient(app);
  const attempt = async (change) => {
    const account = { name: "Студент", email: "new@example.com", password: PASSWORD, ...change };
    return (await client.post("/api/auth/register", account)).status;
  };
  assert.equal(await attempt({ email: "TAKEN@example.com" }), 409);
  assert.equal(await attempt({ email: "нет" }), 400);
  assert.equal(await attempt({ password: "12345678" }), 400);
  assert.equal(await attempt({ name: "" }), 400);
  assert.equal(await attempt({ password: { $ne: null } }), 400);
});

test("login works, and a wrong password looks the same as an unknown email", async () => {
  await registerClient(app, "login@example.com");
  const client = createClient(app);
  const wrong = await client.post("/api/auth/login", { email: "login@example.com", password: "не тот пароль" });
  const unknown = await client.post("/api/auth/login", { email: "nobody@example.com", password: "не тот пароль" });
  assert.deepEqual([wrong.status, wrong.body], [401, { error: "Неверный email или пароль." }]);
  assert.deepEqual([unknown.status, unknown.body], [wrong.status, wrong.body]);

  assert.equal((await client.post("/api/auth/login", { email: "LOGIN@example.com", password: PASSWORD })).status, 200);
  assert.equal((await client.get("/api/planner")).status, 200);
  await client.post("/api/auth/logout");
  assert.equal((await client.get("/api/planner")).status, 401);
});

test("the eleventh failed login in 15 minutes is blocked, other people are not", async () => {
  await registerClient(app, "victim@example.com");
  const login = (password, ip) =>
    createClient(app).post("/api/auth/login", { email: "victim@example.com", password }, { "X-Real-IP": ip });
  for (let i = 0; i < 10; i += 1) assert.equal((await login(`guess-${i}`, "203.0.113.7")).status, 401);

  const blocked = await login(PASSWORD, "203.0.113.7");
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get("retry-after")) > 0);
  assert.equal((await login(PASSWORD, "198.51.100.2")).status, 200);
});

test("the recovery code resets the password once and closes old sessions", async () => {
  const client = await registerClient(app, "forgot@example.com");
  const other = createClient(app);
  const next = "новый-пароль-2027";
  const recover = (code) => other.post("/api/auth/recover", { email: "forgot@example.com", code, password: next });

  assert.equal((await recover("AAAAA-AAAAA-AAAAA-AAAAA")).status, 400);
  const done = await recover(` ${client.recoveryCode.toLowerCase().replaceAll("-", " ")} `);
  assert.equal(done.status, 200);
  assert.notEqual(done.body.recoveryCode, client.recoveryCode);
  assert.equal((await client.get("/api/planner")).status, 401, "старая сессия закрыта");
  assert.equal((await recover(client.recoveryCode)).status, 400, "код одноразовый");
  const login = await createClient(app).post("/api/auth/login", { email: "forgot@example.com", password: next });
  assert.equal(login.status, 200);
});

test("changing the password needs the current one and signs out other devices", async () => {
  const laptop = await registerClient(app, "change@example.com");
  const phone = createClient(app);
  await phone.post("/api/auth/login", { email: "change@example.com", password: PASSWORD });
  assert.equal((await laptop.get("/api/account/sessions")).body.sessions.length, 2);

  const change = async (current, next) => (await laptop.post("/api/account/password", { current, next })).status;
  assert.equal(await change("мимо-мимо-1", "совсем-другой-1"), 403);
  assert.equal(await change(PASSWORD, "123"), 400);
  assert.equal(await change(PASSWORD, "совсем-другой-1"), 200);
  assert.equal((await laptop.get("/api/planner")).status, 200);
  assert.equal((await phone.get("/api/planner")).status, 401);
});

test("account settings are validated and saved", async () => {
  const client = await registerClient(app, "settings@example.com");
  const settings = { name: "Тё Павел", group: "252/2Р", dailyHours: 4.5, remindHours: 48, timeZone: "Asia/Tokyo" };
  const { user } = (await client.patch("/api/account", settings)).body;
  for (const [field, value] of Object.entries(settings)) assert.equal(user[field], value, field);
  assert.equal((await client.patch("/api/account", { dailyHours: 40 })).status, 400);
  assert.equal((await client.patch("/api/account", { email: "hacker@example.com" })).body.user.email, "settings@example.com");
});

test("an expired session is rejected, an active one is extended once a day", async () => {
  const client = await registerClient(app, "session@example.com");
  const setSession = (sql) => db.query(`update sessions set ${sql} where user_id = $1`, [client.user.id]);

  await setSession("last_seen_at = now() - interval '2 days', expires_at = now() + interval '3 days'");
  assert.equal((await client.get("/api/planner")).headers.getSetCookie().length, 1);
  const [{ days }] = await db.query(
    "select extract(day from expires_at - now())::int as days from sessions where user_id = $1",
    [client.user.id]
  );
  assert.ok(days >= 29);
  assert.equal((await client.get("/api/planner")).headers.getSetCookie().length, 0);

  await setSession("expires_at = now() - interval '1 minute'");
  assert.equal((await client.get("/api/planner")).status, 401);
});

test("requests from another site are rejected even with a valid cookie", async () => {
  const client = await registerClient(app, "csrf@example.com");
  const attempt = async (headers) => (await client.post("/api/planner/changes", { tasks: [] }, headers)).status;
  assert.equal(await attempt({ Origin: "https://evil.example" }), 403);
  assert.equal(await attempt({ Origin: "null" }), 403);
  assert.equal(await attempt({ "Content-Type": "text/plain" }), 415);
  assert.equal(await attempt({}), 200);
});

test("deleting the account asks for the password and removes everything", async () => {
  const client = await registerClient(app, "bye@example.com");
  await client.post("/api/planner/changes", { tasks: [createTask()] });
  assert.equal((await client.delete("/api/account", { password: "мимо" })).status, 403);
  assert.equal((await client.delete("/api/account", { password: PASSWORD })).status, 200);
  assert.equal((await db.query("select 1 from users where id = $1", [client.user.id])).length, 0);
  for (const table of ["sessions", "subjects", "tasks"]) {
    assert.equal((await db.query(`select 1 from ${table} where user_id = $1`, [client.user.id])).length, 0, table);
  }
  assert.equal((await client.get("/api/planner")).status, 401);
});

test("health, unknown addresses and caching headers", async () => {
  const client = createClient(app);
  const health = await client.get("/api/health");
  assert.deepEqual(health.body, { ok: true, database: true });
  assert.equal(health.headers.get("cache-control"), "no-store");
  assert.equal((await client.get("/api/nope")).status, 404);

  const broken = createTestApp({ query: async () => Promise.reject(new Error("password=secret")) });
  const down = await createClient(broken).get("/api/health");
  assert.deepEqual([down.status, down.body], [503, { ok: false, database: false }]);
});

test("the device list names phones and browsers correctly", () => {
  const chrome = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0";
  for (const [userAgent, name] of [
    [`Mozilla/5.0 (Linux; Android 14; Pixel 7) ${chrome} Mobile Safari/537.36`, "Chrome, Android"],
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${chrome} Safari/537.36`, "Chrome, Windows"],
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${chrome} Safari/537.36 Edg/143.0.0.0`, "Edge, Windows"],
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${chrome} YaBrowser/25.12 Safari/537.36`, "Яндекс Браузер, Windows"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1", "Safari, iPhone"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0", "Firefox, macOS"],
    [undefined, "Неизвестное устройство"],
  ]) assert.equal(describeDevice(userAgent), name);
});
