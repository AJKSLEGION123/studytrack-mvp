import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "../src/api/client.js";
import { createPlannerActions } from "../src/state/plannerActions.js";
import { createPlannerStore, readGuestData, SYNC } from "../src/state/plannerStore.js";
import { createTask } from "./helpers/api.mjs";

beforeEach(() => {
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
});

/** Сервер в памяти с теми же правилами: сохраняет по id и отвечает полным списком. */
function createFakeApi() {
  const data = { tasks: [], subjects: [] };
  const fake = {
    data,
    requests: [],
    fail: null,
    onRequest: null,
    onRead: null,
    async get() {
      if (fake.fail) throw fake.fail;
      const answer = structuredClone(data);
      await fake.onRead?.();
      return answer;
    },
    async post(_path, body) {
      fake.requests.push(structuredClone(body));
      fake.onRequest?.();
      if (fake.fail) throw fake.fail;
      for (const [kind, deleted] of [["tasks", "deletedTasks"], ["subjects", "deletedSubjects"]]) {
        for (const { changed, ...record } of body[kind]) {
          const index = data[kind].findIndex((item) => item.id === record.id);
          if (!changed) data[kind].splice(index < 0 ? data[kind].length : index, 1, record);
          else if (index >= 0) for (const field of changed) data[kind][index][field] = record[field];
        }
        data[kind] = data[kind].filter((item) => !body[deleted].includes(item.id));
      }
      return structuredClone(data);
    },
  };
  return fake;
}

function open(api, userId = "u1") {
  let counter = 0;
  const store = createPlannerStore({ userId, api });
  const actions = createPlannerActions(store, { createId: () => `new-${(counter += 1)}`, now: () => new Date(2026, 11, 22, 12) });
  return { store, actions, titles: () => store.getState().tasks.map((task) => task.title) };
}

test("an edit is visible at once and reaches the server with its new subject", async () => {
  const api = createFakeApi();
  const { store, actions, titles } = open(api);
  actions.createTask(createTask({ title: "Эссе", subject: "Этика" }));
  assert.deepEqual(titles(), ["Эссе"]);
  assert.equal(store.getState().sync.pending, 2);

  await store.synchronize();
  assert.deepEqual(store.getState().sync, { status: SYNC.SAVED, pending: 0, message: "" });
  assert.equal(api.data.tasks[0].title, "Эссе");
  assert.deepEqual(api.data.subjects.map((subject) => subject.name), ["Этика"]);
});

test("offline edits survive a page reload and are sent later", async () => {
  const api = createFakeApi();
  api.fail = new ApiError("Нет связи");
  const first = open(api);
  first.actions.createTask(createTask({ title: "Офлайн" }));
  await first.store.synchronize();
  assert.equal(first.store.getState().sync.status, SYNC.OFFLINE);

  const second = open(api);
  assert.deepEqual(second.titles(), ["Офлайн"]);
  api.fail = null;
  await second.store.synchronize({ refresh: true });
  assert.equal(api.data.tasks.length, 1);
  assert.equal(second.store.getState().sync.status, SYNC.SAVED);
});

test("an edit made while a request is running is not lost", async () => {
  const api = createFakeApi();
  const { store, actions, titles } = open(api);
  const task = actions.createTask(createTask({ title: "Первая версия" }));
  api.onRequest = () => {
    api.onRequest = null;
    actions.updateTask(task.id, { title: "Вторая версия" });
  };
  await store.synchronize();
  assert.deepEqual(titles(), ["Вторая версия"]);
  assert.equal(api.data.tasks[0].title, "Вторая версия");
  assert.equal(api.requests.length, 2);
});

test("changes from another device appear after a refresh and do not erase local edits", async () => {
  const api = createFakeApi();
  const { store, actions, titles } = open(api);
  actions.createTask(createTask({ title: "Моё" }));
  await store.synchronize();
  api.data.tasks.push(createTask({ id: "phone", title: "С телефона" }));
  await store.synchronize({ refresh: true });
  assert.deepEqual(titles().sort(), ["Моё", "С телефона"]);
});

test("an edit from a stale tab changes only its own field", async () => {
  const api = createFakeApi();
  const { store, actions } = open(api);
  const task = actions.createTask(createTask({ title: "Курсовая" }));
  await store.synchronize();
  api.data.tasks[0].notes = "Заметка с телефона";
  api.data.subjects[0].name = "Базы данных 2";
  actions.setStatus(task.id, "DONE");
  await store.synchronize();
  assert.deepEqual([api.data.tasks[0].status, api.data.tasks[0].notes], ["DONE", "Заметка с телефона"]);
  assert.equal(store.getState().tasks[0].notes, "Заметка с телефона");
  assert.deepEqual(api.data.subjects.map((subject) => subject.name), ["Базы данных 2"]);

  api.data.tasks = [];
  actions.logTime(task.id, 30);
  await store.synchronize();
  assert.deepEqual([api.data.tasks, store.getState().tasks], [[], []], "удалённое на телефоне не возвращается");
});

test("a slow answer does not hide a task saved in another tab", async () => {
  const api = createFakeApi();
  const [slow, other] = [open(api), open(api)];
  api.onRead = async () => {
    api.onRead = null;
    other.actions.createTask(createTask({ title: "Из соседней вкладки" }));
    await other.store.synchronize();
  };
  await slow.store.synchronize({ refresh: true });
  assert.deepEqual(slow.titles(), ["Из соседней вкладки"]);
});

test("a full browser storage is reported", () => {
  const { store, actions } = open(null, null);
  assert.equal(store.getState().isStored, true);
  localStorage.setItem = () => {
    throw new Error("QuotaExceededError");
  };
  actions.createTask(createTask());
  assert.equal(store.getState().isStored, false);
});

test("undoing «done» keeps the time and the grade added after it", () => {
  const { store, actions } = open(null, null);
  const task = actions.createTask(createTask({ repeat: "WEEKLY" }));
  const find = (id) => store.getState().tasks.find((item) => item.id === id);
  const { next, undo } = actions.setStatus(task.id, "DONE");
  actions.logTime(task.id, 45);
  actions.updateTask(task.id, { grade: 11 });
  actions.setStatus(next.id, "DONE");
  undo();
  const { status, spentMinutes, grade, repeat } = find(task.id);
  assert.deepEqual({ status, spentMinutes, grade, repeat }, { status: "TODO", spentMinutes: 45, grade: 11, repeat: "NONE" });
  assert.equal(store.getState().tasks.filter((item) => item.repeat === "WEEKLY" && item.title === task.title).length, 1, "серия одна");
});

test("actions on a deleted task do nothing", () => {
  const { store, actions } = open(null, null);
  const task = actions.createTask(createTask());
  actions.deleteTask(task.id);
  const before = store.getState().tasks.length;
  actions.logTime(task.id, -10);
  actions.toggleStep(task.id, "s");
  actions.setStatus(task.id, "DONE").undo();
  actions.deleteTask(task.id)();
  assert.equal(actions.updateTask(task.id, { title: "Другое" }), false);
  assert.equal(store.getState().tasks.length, before);
});

test("removing the examples keeps the user's own tasks and renamed examples", () => {
  const { store, actions, titles } = open(null, null);
  actions.createTask(createTask({ title: "Моё задание" }));
  actions.updateTask("st-2", { title: "Теперь это моё" });
  const restore = actions.clearDemo();
  assert.deepEqual(titles().sort(), ["Моё задание", "Теперь это моё"]);
  assert.deepEqual(store.getState().subjects.map((subject) => subject.name).sort(), ["Vibe Coding", "Базы данных"]);
  restore();
  assert.equal(titles().length, 9);
});

test("rejected changes stay visible until the user discards them", async () => {
  const api = createFakeApi();
  const { store, actions, titles } = open(api);
  actions.createTask(createTask({ title: "Плохая" }));
  api.fail = new ApiError("Задание №1: слишком длинное.", 400);
  await store.synchronize();
  assert.equal(store.getState().sync.status, SYNC.REJECTED);
  assert.match(store.getState().sync.message, /слишком длинное/);
  assert.deepEqual(titles(), ["Плохая"]);
  api.fail = null;
  await store.discardChanges();
  assert.deepEqual(titles(), []);
  assert.equal(store.getState().sync.status, SYNC.SAVED);
});

test("after the session ends edits are kept for the next login", async () => {
  const api = createFakeApi();
  const { store, actions } = open(api);
  api.fail = new ApiError("Войдите", 401);
  await store.synchronize({ refresh: true });
  actions.createTask(createTask({ title: "Ждёт входа" }));
  assert.equal(store.getState().sync.status, SYNC.SIGNED_OUT);
  api.fail = null;
  const next = open(api);
  await next.store.synchronize();
  assert.equal(api.data.tasks[0].title, "Ждёт входа");
});

test("two users on one device do not see each other's data, and wipe removes it", async () => {
  const api = createFakeApi();
  const anna = open(api, "anna");
  anna.actions.createTask(createTask({ title: "Анна" }));
  assert.deepEqual(open(createFakeApi(), "boris").titles(), []);
  anna.store.wipe();
  assert.deepEqual(open(createFakeApi(), "anna").titles(), []);
});

test("a guest starts with demo data that is not stored until the first edit", () => {
  const { store, actions } = open(null, null);
  assert.equal(store.getState().tasks.length, 8);
  assert.equal(store.getState().sync.status, SYNC.LOCAL);
  assert.equal(readGuestData(), null);
  actions.setStatus("st-2", "DONE");
  assert.equal(readGuestData().tasks.find((task) => task.id === "st-2").status, "DONE");
});

test("actions: undo, steps, time, subject rename and import", () => {
  const { store, actions } = open(null, null);
  actions.clearAll();
  const task = actions.createTask(createTask({ subject: "ai core", repeat: "WEEKLY", steps: [{ id: "s", title: "Шаг", done: false }] }));
  const find = (id) => store.getState().tasks.find((item) => item.id === id);

  actions.toggleStep(task.id, "s");
  assert.equal(find(task.id).steps[0].done, true);
  actions.logTime(task.id, 30);
  assert.deepEqual([find(task.id).spentMinutes, find(task.id).status], [30, "IN_PROGRESS"]);

  const { next, undo } = actions.setStatus(task.id, "DONE");
  assert.equal(find(next.id).deadline, "2026-12-31T18:00");
  undo();
  assert.deepEqual([find(next.id), find(task.id).status, find(task.id).repeat], [undefined, "IN_PROGRESS", "WEEKLY"]);

  const [subject] = store.getState().subjects;
  actions.saveSubject({ ...subject, name: "AI Core" });
  assert.equal(find(task.id).subject, "AI Core");
  actions.importData({
    tasks: [createTask({ id: "imported", subject: "AI CORE" })],
    subjects: [{ name: "ai core", color: "pink" }, { name: "Этика", color: "pink" }, { name: "ЭТИКА", color: "blue" }, { name: "", color: "red" }],
  });
  assert.equal(find("imported").subject, "AI Core");
  assert.deepEqual(store.getState().subjects.map((item) => item.name), ["AI Core", "Этика"]);

  const restore = actions.deleteTask(task.id);
  assert.equal(find(task.id), undefined);
  restore();
  assert.ok(find(task.id));
});

test("an answer that comes after signing out does not return the data to the device", async () => {
  const api = createFakeApi();
  const { store, actions } = open(api);
  api.onRequest = () => store.wipe();
  actions.createTask(createTask());
  await store.synchronize();
  assert.equal(localStorage.getItem("studytrack_data_v2_u1"), null);
  assert.equal(localStorage.getItem("studytrack_outbox_v2_u1"), null);
});
