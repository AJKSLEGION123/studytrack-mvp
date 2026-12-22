import test, { before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createPushSender, isPushEndpoint } from "../server/reminders/push.js";
import { deleteExpired, sendDueReminders } from "../server/reminders/sendDue.js";
import { createTelegramBot } from "../server/reminders/telegram.js";
import { createClient, createTask, createTestApp, createTestDatabase, registerClient } from "./helpers/api.mjs";

const KEYS = { p256dh: "B".repeat(87), auth: "a".repeat(22) };
const endpoint = (name) => `https://fcm.googleapis.com/fcm/send/${name}`;
// Срок в тестах — 24 декабря, 18:00 по Алматы (13:00 UTC), работы на 2.5 часа.
const DEADLINE_UTC = Date.UTC(2026, 11, 24, 13, 0);
const hoursBefore = (hours) => new Date(DEADLINE_UTC - hours * 3600000);

let db;
let app;
let push;
let telegram;
let sent = [];
let telegramCalls = [];
let failWith = null;

before(async () => {
  db = await createTestDatabase();
  push = createPushSender({ VAPID_PUBLIC_KEY: "public", VAPID_PRIVATE_KEY: "private" }, async (subscription, payload) => {
    if (failWith) throw Object.assign(new Error("push failed"), { statusCode: failWith });
    sent.push({ endpoint: subscription.endpoint, ...JSON.parse(payload) });
  });
  telegram = createTelegramBot({ TELEGRAM_BOT_TOKEN: "42:test" }, async (url, { body }) => {
    telegramCalls.push({ method: url.split("/").at(-1), ...JSON.parse(body) });
    return Response.json({ ok: true, result: { username: "studytrack_test_bot" } });
  });
  app = createTestApp(db, { push, telegram, now: () => hoursBefore(30) });
});

beforeEach(() => {
  sent = [];
  telegramCalls = [];
  failWith = null;
});

async function clientWithPush(name, tasks, settings) {
  const client = await registerClient(app, `${name}@example.com`);
  if (settings) await client.patch("/api/account", settings);
  await client.post("/api/planner/changes", { tasks });
  const { status } = await client.post("/api/push/subscriptions", { endpoint: endpoint(name), keys: KEYS });
  assert.equal(status, 201);
  return client;
}

const run = (now) => sendDueReminders({ db, push, telegram, now });
const mine = (name) => sent.filter((message) => message.endpoint === endpoint(name));

test("a reminder comes once at the chosen time and once more when it is time to start", async () => {
  await clientWithPush("timing", [createTask()]);
  await run(hoursBefore(24.2));
  assert.equal(mine("timing").length, 0, "ещё рано");
  await run(hoursBefore(23.9));
  await run(hoursBefore(23.6));
  const [first, ...rest] = mine("timing");
  assert.equal(rest.length, 0);
  assert.equal(first.title, "Скоро сдавать");
  assert.equal(first.body, "Лабораторная №4 (Базы данных). Срок через 23 ч., работы примерно на 2,5 ч.");
  assert.equal(first.url, "/app?task=t-1");

  await run(hoursBefore(4.4));
  await run(hoursBefore(4.1));
  assert.deepEqual(mine("timing").map((message) => message.title), ["Скоро сдавать", "Пора начинать"]);
  await run(hoursBefore(-0.1));
  assert.equal(mine("timing").length, 2, "после срока не напоминаем");
});

test("done and muted tasks stay silent, several tasks go in one message", async () => {
  await clientWithPush("group", [
    createTask({ id: "a", title: "Первая" }),
    createTask({ id: "b", title: "Вторая", deadline: "2026-12-24T19:00" }),
    createTask({ id: "c", title: "Сданная", status: "DONE" }),
    createTask({ id: "d", title: "Тихая", remind: false }),
  ]);
  await run(hoursBefore(20));
  const [message, ...rest] = mine("group");
  assert.equal(rest.length, 0);
  assert.equal(message.title, "Скоро сдавать: 2");
  assert.match(message.body, /Первая[^]*Вторая/);
  assert.doesNotMatch(message.body, /Сданная|Тихая/);
});

test("the lead time and the time zone come from the account", async () => {
  // 18:00 в Лондоне — это 18:00 UTC, на 5 часов позже, чем в Алматы. Работы мало, поэтому «пора начинать» ещё не наступило.
  const task = createTask({ estimatedHours: 0.5 });
  await clientWithPush("zone", [task], { remindHours: 3, timeZone: "Europe/London" });
  await run(hoursBefore(-1.9));
  assert.equal(mine("zone").length, 0);
  await run(hoursBefore(-2.1));
  assert.deepEqual(mine("zone").map((message) => message.title), ["Скоро сдавать"]);
});

test("moving the deadline brings a new reminder", async () => {
  const client = await clientWithPush("moved", [createTask()]);
  await run(hoursBefore(20));
  await client.post("/api/planner/changes", { tasks: [createTask({ deadline: "2026-12-25T18:00" })] });
  await run(hoursBefore(19));
  assert.equal(mine("moved").length, 1);
  await run(hoursBefore(-2));
  assert.equal(mine("moved").length, 2);
});

test("a failed delivery is retried, a dead subscription is removed", async (t) => {
  t.mock.method(console, "error", () => {});
  const client = await clientWithPush("retry", [createTask()]);
  const countDevices = async () =>
    (await db.query("select 1 from push_subscriptions where user_id = $1", [client.user.id])).length;

  failWith = 500;
  await run(hoursBefore(20));
  assert.equal(await countDevices(), 1);
  failWith = null;
  await run(hoursBefore(19.75));
  assert.equal(mine("retry").length, 1);

  failWith = 410;
  await run(hoursBefore(4));
  assert.equal(await countDevices(), 0);
});

test("two overlapping runs send one message", async () => {
  await clientWithPush("overlap", [createTask()]);
  await Promise.all([run(hoursBefore(20)), run(hoursBefore(20))]);
  assert.equal(mine("overlap").length, 1);
});

test("only real push services are accepted as endpoints", async () => {
  for (const good of [
    endpoint("x"),
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://wns2-par02p.notify.windows.com/w/?token=1",
    "https://web.push.apple.com/abc",
  ]) {
    assert.equal(isPushEndpoint(good), true, good);
  }
  for (const bad of [
    "http://fcm.googleapis.com/x",
    "https://169.254.169.254/latest",
    "https://fcm.googleapis.com.evil.com/x",
    "https://fcm.googleapis.com:8443/x",
    "https://evilnotify.windows.com/x",
    "nope",
    null,
  ]) {
    assert.equal(isPushEndpoint(bad), false, String(bad));
  }
  const client = await registerClient(app, "ssrf@example.com");
  const subscribe = async (who, url) => (await who.post("/api/push/subscriptions", { endpoint: url, keys: KEYS })).status;
  assert.equal(await subscribe(client, "https://localhost/x"), 400);
  assert.equal(await subscribe(createClient(app), endpoint("x")), 401);
});

test("Telegram: linking, reminders, /tasks and /stop", async () => {
  const client = await registerClient(app, "telegram@example.com");
  await client.post("/api/planner/changes", { tasks: [createTask()] });
  const { url } = (await client.post("/api/telegram/link")).body;
  assert.match(url, /^https:\/\/t\.me\/studytrack_test_bot\?start=/);
  const token = new URL(url).searchParams.get("start");
  assert.ok(token.length <= 64, "лимит Telegram на параметр start");

  await telegram.setWebhook("https://studytrack.test/api/telegram/webhook");
  const secret = telegramCalls.find((call) => call.method === "setWebhook").secret_token;
  const say = async (text, headers = { "X-Telegram-Bot-Api-Secret-Token": secret }) => {
    const message = { text, chat: { id: 777, type: "private" }, from: { username: "student" } };
    const { status } = await createClient(app).post("/api/telegram/webhook", { message }, headers);
    return { status, reply: telegramCalls.filter((call) => call.method === "sendMessage").at(-1)?.text };
  };

  assert.equal((await say("/tasks", {})).status, 401, "без секрета вебхук закрыт");
  assert.match((await say("/tasks")).reply, /не связан/);
  assert.match((await say(`/start ${token}`)).reply, /Готово/);
  assert.match((await say(`/start ${token}`)).reply, /устарела/, "ссылка одноразовая");
  const connected = (await client.get("/api/auth/session")).body.user.telegram;
  assert.deepEqual(connected, { connected: true, name: "@student" });

  assert.match((await say("/tasks")).reply, /Лабораторная №4 \(Базы данных\)\nчт, 24 дек\., 18:00, через 1 дн\. 6 ч\./);
  await run(hoursBefore(20));
  assert.match(telegramCalls.at(-1).text, /Срок через 20 ч\./);
  assert.match((await say("/stop")).reply, /отключены/);
  assert.equal((await client.get("/api/auth/session")).body.user.telegram.connected, false);
});

test("without keys and a token the channels are reported as off", async () => {
  const plain = createTestApp(db);
  assert.equal(createTelegramBot({}), null);
  assert.equal(createPushSender({}), null);
  assert.deepEqual((await createClient(plain).get("/api/auth/session")).body.features, { pushKey: null, telegram: false });
  const client = await registerClient(plain, "plain@example.com");
  assert.equal((await client.post("/api/push/test")).status, 503);
  assert.equal((await client.post("/api/telegram/link")).status, 503);
});

test("deleteExpired removes only what has expired", async () => {
  const old = await registerClient(app, "old@example.com");
  const fresh = await registerClient(app, "fresh@example.com");
  await db.query("update sessions set expires_at = now() - interval '1 day' where user_id = $1", [old.user.id]);
  await deleteExpired(db);
  assert.equal((await db.query("select 1 from sessions where user_id = $1", [old.user.id])).length, 0);
  assert.equal((await fresh.get("/api/planner")).status, 200);
});
