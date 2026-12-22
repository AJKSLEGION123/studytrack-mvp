import test, { before } from "node:test";
import assert from "node:assert/strict";
import { migrate } from "../server/db/migrate.js";
import { createClient, createTask, createTestApp, createTestDatabase, registerClient } from "./helpers/api.mjs";

let db;
let app;
before(async () => {
  db = await createTestDatabase();
  app = createTestApp(db);
});

const change = (client, body) => client.post("/api/planner/changes", body);
const titles = ({ body }) => body.tasks.map((task) => task.title);

test("migrations are applied once", async () => {
  assert.deepEqual(await migrate(db), []);
});

test("a task comes back exactly as it was sent", async () => {
  const client = await registerClient(app, "roundtrip@example.com");
  const subject = { id: "sb", name: "Базы данных", color: "green", teacher: "Иванов" };
  const task = createTask({
    title: "Отчёт «ёлка» 'x'; drop table tasks;--",
    url: "https://mystat.itstep.org/homework?a=1&b=2",
    notes: "Две\nстроки",
    spentMinutes: 45,
    status: "DONE",
    completedAt: "2026-12-20T10:15:30.123Z",
    repeat: "WEEKLY",
    steps: [{ id: "s1", title: "Шаг", done: true }],
    grade: 11,
    remind: false,
  });
  const saved = await change(client, { tasks: [task], subjects: [subject] });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body, { tasks: [task], subjects: [subject] });
  assert.deepEqual((await client.get("/api/planner")).body, saved.body);
});

test("sending the same change twice is safe, and the last version wins", async () => {
  const client = await registerClient(app, "retry@example.com");
  await change(client, { tasks: [createTask()] });
  await change(client, { tasks: [createTask()] });
  const result = await change(client, { tasks: [createTask({ title: "Новое название" })] });
  assert.deepEqual(titles(result), ["Новое название"]);
  assert.equal(result.body.subjects.length, 1, "предмет создан один раз");
});

test("a partial change updates only the listed fields and never brings a deleted task back", async () => {
  const client = await registerClient(app, "patch@example.com");
  const send = (body) => client.post("/api/planner/changes", body);
  const steps = [{ id: "s", title: "Шаг", done: true }];
  await send({ tasks: [createTask({ notes: "С телефона", steps, grade: null })] });

  const stale = createTask({ subject: "Старое название", status: "DONE", completedAt: "2026-12-22T10:00:00.000Z", repeat: "WEEKLY" });
  const { body } = await send({ tasks: [{ ...stale, changed: ["status", "completedAt"] }] });
  assert.deepEqual(body.tasks, [createTask({ notes: "С телефона", steps, status: "DONE", completedAt: "2026-12-22T10:00:00.000Z" })]);
  assert.deepEqual(body.subjects.map((subject) => subject.name), ["Базы данных"], "старое название предмета не воскресло");

  const moved = await send({ tasks: [{ ...stale, subject: "Этика", changed: ["subject"] }] });
  assert.equal(moved.body.tasks[0].subject, "Этика");
  const [subject] = body.subjects;
  const renamed = await send({ subjects: [{ ...subject, name: "этика", color: "pink", changed: ["name", "color"] }] });
  const after = renamed.body.subjects.find((item) => item.id === subject.id);
  assert.deepEqual([after.name, after.color], ["Базы данных", "pink"], "занятое название не забирается");

  await send({ deletedTasks: ["t-1"] });
  assert.deepEqual((await send({ tasks: [{ ...stale, changed: ["status"] }] })).body.tasks, []);
  assert.equal((await send({ tasks: [{ ...stale, changed: ["user_id"] }] })).status, 400);
  assert.equal((await send({ tasks: [{ ...stale, changed: "status" }] })).status, 400);
});

test("users cannot see, change or delete each other's data", async () => {
  const anna = await registerClient(app, "anna@example.com");
  const boris = await registerClient(app, "boris@example.com");
  const { body } = await change(anna, { tasks: [createTask({ title: "Задание Анны" })] });
  assert.deepEqual(titles(await change(boris, { tasks: [createTask({ title: "Задание Бориса" })] })), ["Задание Бориса"]);
  await change(boris, { deletedTasks: ["t-1"], deletedSubjects: [body.subjects[0].id] });

  const after = await anna.get("/api/planner");
  assert.deepEqual(titles(after), ["Задание Анны"]);
  assert.equal(after.body.subjects.length, 1);
});

test("one bad record cancels the whole batch and is named in the error", async () => {
  const client = await registerClient(app, "atomic@example.com");
  const bad = createTask({ id: "t-2", title: "Плохая", estimatedHours: 0 });
  const { status, body } = await change(client, { tasks: [createTask(), bad] });
  assert.equal(status, 400);
  assert.equal(body.error, "Задание №2 «Плохая»: Оценка трудозатрат должна быть от 0,5 до 100 часов.");
  assert.deepEqual((await client.get("/api/planner")).body.tasks, []);
});

test("malformed bodies get a 400, not a 500", async () => {
  const client = await registerClient(app, "malformed@example.com");
  for (const body of [
    { tasks: "нет" },
    { tasks: [null] },
    { tasks: [createTask(), createTask()] },
    { tasks: Array.from({ length: 501 }, (_, i) => createTask({ id: `t${i}` })) },
    { deletedTasks: [5] },
    { subjects: [{ id: "s", name: "X", color: "url(evil)" }] },
    { tasks: [createTask({ completedAt: "2026-99-99T00:00:00Z", status: "DONE" })] },
    { tasks: [createTask({ deadline: "2026-12-24T25:00" })] },
    { tasks: [createTask({ title: "нулевой \u0000 символ" })] },
    [],
  ]) {
    const response = await change(client, body);
    assert.equal(response.status, 400, JSON.stringify(body).slice(0, 80));
    assert.equal(typeof response.body.error, "string");
  }
});

test("renaming a subject moves its tasks, and a subject with tasks is not deleted", async () => {
  const client = await registerClient(app, "subjects@example.com");
  const subject = { id: "sb-1", name: "Базы", color: "green", teacher: "" };
  await change(client, { subjects: [subject], tasks: [createTask({ subject: "Базы" })] });

  const renamed = await change(client, { subjects: [{ ...subject, name: "Базы данных" }] });
  assert.equal(renamed.body.tasks[0].subject, "Базы данных");
  assert.equal((await change(client, { deletedSubjects: ["sb-1"] })).body.subjects.length, 1);
  const emptied = await change(client, { deletedSubjects: ["sb-1"], deletedTasks: ["t-1"] });
  assert.deepEqual(emptied.body, { tasks: [], subjects: [] });
});

test("the same subject created on two devices stays one", async () => {
  const client = await registerClient(app, "merge@example.com");
  await change(client, { subjects: [{ id: "laptop", name: "Этика", color: "blue", teacher: "" }] });
  const { body, status } = await change(client, {
    subjects: [{ id: "phone", name: "ЭТИКА", color: "pink", teacher: "" }],
    tasks: [createTask({ subject: "ЭТИКА" })],
  });
  assert.equal(status, 200);
  assert.deepEqual(body.subjects.map((subject) => subject.id), ["laptop"]);
  assert.equal(body.tasks[0].subject, "Этика");
});

test("a subject can take the name of one deleted in the same batch", async () => {
  const client = await registerClient(app, "swap@example.com");
  const old = { id: "a", name: "Старый", color: "blue", teacher: "" };
  await change(client, { subjects: [old, { id: "b", name: "Нужный", color: "pink", teacher: "" }] });
  const { body } = await change(client, { subjects: [{ ...old, name: "Нужный" }], deletedSubjects: ["b"] });
  assert.deepEqual(body.subjects.map((subject) => [subject.id, subject.name]), [["a", "Нужный"]]);
});

test("a shared link shows only public fields of future tasks and can be turned off", async () => {
  const owner = await registerClient(app, "owner@example.com", { name: "Аня" });
  const future = { subject: "AI Core", deadline: "2035-01-10T18:00" };
  await change(owner, {
    subjects: [{ id: "sb", name: "AI Core", color: "blue", teacher: "" }],
    tasks: [
      createTask({ ...future, id: "future", notes: "личное", grade: 5, url: "https://example.com" }),
      createTask({ ...future, id: "past", deadline: "2024-01-10T18:00" }),
      createTask({ ...future, id: "other", subject: "Этика" }),
    ],
  });
  const { token } = (await owner.post("/api/shares", { subjectId: "sb" })).body.share;
  assert.equal((await owner.post("/api/shares", { subjectId: "sb" })).body.share.token, token, "ссылка на предмет одна");

  const guest = createClient(app);
  assert.deepEqual((await guest.get(`/api/shares/${token}`)).body, {
    author: "Аня",
    subject: "AI Core",
    color: "blue",
    tasks: [{ id: "future", title: "Лабораторная №4", deadline: "2035-01-10T18:00", estimatedHours: 2.5, url: "https://example.com" }],
  });

  const stranger = await registerClient(app, "stranger@example.com");
  assert.equal((await stranger.post("/api/shares", { subjectId: "sb" })).status, 404);
  await stranger.delete(`/api/shares/${token}`);
  assert.equal((await guest.get(`/api/shares/${token}`)).status, 200, "чужую ссылку отключить нельзя");
  await owner.delete(`/api/shares/${token}`);
  assert.equal((await guest.get(`/api/shares/${token}`)).status, 404);
});

test("the calendar feed uses the user's time zone, and a new link disables the old one", async () => {
  const client = await registerClient(app, "calendar@example.com");
  await change(client, { tasks: [createTask(), createTask({ id: "done", status: "DONE" })] });
  const feed = await createClient(app).get(client.user.calendarPath);
  assert.equal(feed.status, 200);
  assert.match(feed.headers.get("content-type"), /text\/calendar/);
  assert.match(feed.body, /DTEND:20261224T130000Z/, "18:00 в Алматы — это 13:00 UTC");
  assert.equal(feed.body.match(/BEGIN:VEVENT/g).length, 1, "сданное не попадает в календарь");

  const { calendarPath } = (await client.post("/api/account/calendar-link")).body.user;
  assert.notEqual(calendarPath, client.user.calendarPath);
  assert.equal((await client.get(client.user.calendarPath)).status, 404);
  assert.equal((await client.get(calendarPath)).status, 200);
});
