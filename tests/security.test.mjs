import test, { before } from "node:test";
import assert from "node:assert/strict";
import { buildCalendarFile } from "../src/domain/ics.js";
import { exportToJson, parseImport, tasksToCsv } from "../src/domain/transfer.js";
import { sendDueReminders } from "../server/reminders/sendDue.js";
import { createPushSender } from "../server/reminders/push.js";
import { createClient, createTask, createTestApp, createTestDatabase, PASSWORD, registerClient } from "./helpers/api.mjs";

const KEYS = { p256dh: "B".repeat(87), auth: "a".repeat(22) };
const endpoint = (name) => `https://fcm.googleapis.com/fcm/send/${name}`;
const NOW = new Date(Date.UTC(2026, 11, 24, 3));

let db;
let app;
let push;
let sent = [];
before(async () => {
  db = await createTestDatabase();
  push = createPushSender({ VAPID_PUBLIC_KEY: "public", VAPID_PRIVATE_KEY: "private" }, async (subscription, payload) => {
    if (subscription.endpoint.endsWith("broken")) throw new Error("boom");
    sent.push({ endpoint: subscription.endpoint, bytes: Buffer.byteLength(payload), ...JSON.parse(payload) });
  });
  app = createTestApp(db, { push });
});

const change = (client, body, headers) => client.post("/api/planner/changes", body, headers);
const subscribe = (client, name) => client.post("/api/push/subscriptions", { endpoint: endpoint(name), keys: KEYS });

test("a time zone the database does not know is rejected and cannot stop reminders for everyone", async () => {
  const attacker = await registerClient(app, "zone@example.com", { timeZone: "CTT" });
  assert.equal(attacker.user.timeZone, "Asia/Almaty");
  for (const timeZone of ["CTT", "+05:00", "US/Pacific-New", "Mars/Base", ""]) {
    assert.equal((await attacker.patch("/api/account", { timeZone })).status, 400, timeZone);
  }
  assert.equal((await attacker.patch("/api/account", { timeZone: "Etc/GMT-5" })).status, 200);
});

test("changing the password revokes everything that opens the account without it", async () => {
  const owner = await registerClient(app, "owner@example.com");
  const intruder = createClient(app);
  await intruder.post("/api/auth/login", { email: "owner@example.com", password: PASSWORD });
  const stolenCode = (await intruder.post("/api/account/recovery-code", { password: PASSWORD })).body.recoveryCode;
  const calendar = owner.user.calendarPath;
  await subscribe(owner, "owner");
  await subscribe(intruder, "intruder");

  const next = "совсем-другой-1";
  const { status, body } = await owner.post("/api/account/password", { current: PASSWORD, next, endpoint: endpoint("owner") });
  assert.equal(status, 200);
  assert.equal((await intruder.get("/api/planner")).status, 401);
  assert.equal((await intruder.get(calendar)).status, 404);
  assert.equal((await intruder.get(body.user.calendarPath)).status, 200);
  const devices = await db.query("select endpoint from push_subscriptions where user_id = $1", [owner.user.id]);
  assert.deepEqual(devices, [{ endpoint: endpoint("owner") }], "уведомления остались только на текущем устройстве");

  const recover = (code) => intruder.post("/api/auth/recover", { email: "owner@example.com", code, password: "захват-аккаунта-1" });
  assert.equal((await recover(stolenCode)).status, 400);
  assert.equal((await recover(body.recoveryCode)).status, 200, "новый код выдан владельцу и работает");
});

test("a tab that shows another user cannot write into the current account", async () => {
  const [first, second] = [await registerClient(app, "tab-a@example.com"), await registerClient(app, "tab-b@example.com")];
  const headers = { "X-StudyTrack-User": first.user.id };
  assert.equal((await change(second, { tasks: [createTask()] }, headers)).status, 401);
  assert.deepEqual((await second.get("/api/planner")).body.tasks, []);
  assert.equal((await change(first, { tasks: [createTask()] }, headers)).status, 200);
});

test("text is measured the way the database measures it", async () => {
  const client = await registerClient(app, "emoji@example.com");
  assert.equal((await change(client, { tasks: [createTask({ title: "👍👍" })] })).status, 400);
  assert.equal((await change(client, { tasks: [createTask({ title: "👍".repeat(120) })] })).status, 200);
  const { body } = await change(client, { tasks: [createTask({ id: "half", title: "Эссе \ud83d готово" })] });
  assert.equal(body.tasks.find((task) => task.id === "half").title, "Эссе  готово");
  assert.equal((await change(client, { tasks: [createTask({ status: "DONE", completedAt: "2026-02-30T10:00:00Z" })] })).status, 400);
});

test("subjects can swap names in one batch, and a repeated name is one subject", async () => {
  const client = await registerClient(app, "swap@example.com");
  const subject = (id, name, color = "blue") => ({ id, name, color, teacher: "" });
  await change(client, { subjects: [subject("a", "Физика"), subject("b", "Химия")], tasks: [createTask({ subject: "Физика" })] });
  const { body } = await change(client, {
    subjects: [subject("a", "Химия"), subject("b", "Физика"), subject("c", "Физика 2", "green")],
    tasks: [createTask({ subject: "Химия" })],
  });
  assert.deepEqual(body.subjects.map(({ id, name }) => [id, name]).sort(), [["a", "Химия"], ["b", "Физика"], ["c", "Физика 2"]]);
  assert.equal(body.tasks[0].subject, "Химия");
  const repeated = await change(client, { subjects: [subject("x", "Право"), subject("y", "право", "pink")] });
  assert.equal(repeated.status, 200);
  assert.deepEqual(repeated.body.subjects.filter(({ name }) => /право/i.test(name)).map(({ id }) => id), ["y"]);
});

test("parallel requests do not get around the limits", async () => {
  const client = await registerClient(app, "quota@example.com");
  const batch = (n) => Array.from({ length: 500 }, (_, i) => createTask({ id: `q-${n}-${i}` }));
  const results = await Promise.all(Array.from({ length: 6 }, (_, n) => change(client, { tasks: batch(n) })));
  assert.equal(results.filter(({ status }) => status === 200).length, 4);
  assert.equal((await client.get("/api/planner")).body.tasks.length, 2000);

  const heavy = await registerClient(app, "heavy@example.com");
  const notes = "ж".repeat(1000);
  const huge = (n) => Array.from({ length: 400 }, (_, i) => createTask({ id: `h-${n}-${i}`, notes }));
  for (const n of [0, 1]) assert.equal((await change(heavy, { tasks: huge(n) })).status, 200);
  const { status, body } = await change(heavy, { tasks: huge(2) });
  assert.equal(status, 400);
  assert.match(body.error, /закончилось место/);
});

test("a long list of deadlines fits into one notification", async () => {
  sent = [];
  const client = await registerClient(app, "many@example.com");
  const tasks = Array.from({ length: 40 }, (_, i) => createTask({ id: `m-${i}`, title: `${i} ${"Ж".repeat(110)}`, subject: "П".repeat(60) }));
  await change(client, { tasks });
  await subscribe(client, "many");
  await sendDueReminders({ db, push, telegram: null, now: NOW });
  const [message] = sent.filter((item) => item.endpoint === endpoint("many"));
  assert.ok(message.bytes < 3900, `${message.bytes} байт`);
  assert.match(message.body, /И ещё 35\./);
});

test("an error for one user does not leave others without a reminder", async () => {
  sent = [];
  const [bad, good] = [await registerClient(app, "bad@example.com"), await registerClient(app, "good@example.com")];
  for (const [client, name] of [[bad, "bad"], [good, "good"]]) {
    await change(client, { tasks: [createTask()] });
    await subscribe(client, name);
  }
  const failing = {
    ...db,
    query(text, params) {
      if (text.includes("insert into reminders_sent") && params[0] === bad.user.id) throw new Error("foreign key");
      return db.query(text, params);
    },
  };
  await sendDueReminders({ db: failing, push, telegram: null, now: NOW });
  assert.deepEqual(sent.map((item) => item.endpoint).filter((url) => /bad|good/.test(url)), [endpoint("good")]);
});

test("one person cannot lock the whole network out of recovery or login", async () => {
  await registerClient(app, "classmate@example.com");
  const noisy = createClient(app);
  for (let i = 0; i < 12; i += 1) {
    await noisy.post("/api/auth/recover", { email: "noise@example.com", code: "X", password: "какой-то-пароль-1" });
  }
  const { status } = await createClient(app).post("/api/auth/recover", { email: "classmate@example.com", code: "X", password: "какой-то-пароль-1" });
  assert.equal(status, 400, "код неверный, но попытка не заблокирована");
});

test("exported files are safe to open and a big backup can be restored", () => {
  const csv = tasksToCsv([createTask({ title: "Лаба,=cmd|'/c calc'!A1" })]);
  assert.match(csv, /"Лаба,=cmd/);
  const ics = buildCalendarFile([{ ...createTask({ notes: "строка\rATTENDEE:mailto:x@example.com" }), deadlineAt: NOW }]);
  assert.doesNotMatch(ics, /[\r\n]ATTENDEE/);

  let id = 0;
  const backup = exportToJson(Array.from({ length: 2000 }, (_, i) => createTask({ id: `b-${i}` })), []);
  assert.equal(parseImport(backup, "backup.json", () => `n-${(id += 1)}`).tasks.length, 2000);
});
