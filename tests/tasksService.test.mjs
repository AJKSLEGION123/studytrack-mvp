import test from "node:test";
import assert from "node:assert/strict";
import { loadTasks, MAX_BODY_BYTES, MAX_TASKS, saveTasks } from "../server/tasksService.js";

const CODE = "ST-ABCD-EFGH-JKMN";
const NOW = new Date("2026-12-14T10:00:00Z");

function createMemoryStorage() {
  const data = new Map();
  return {
    data,
    async read(code) {
      return data.get(code) ?? null;
    },
    async write(code, value) {
      data.set(code, value);
    },
  };
}

function makeTask(overrides = {}) {
  return {
    id: "st-1",
    title: "Лабораторная №4",
    subject: "Базы данных",
    deadline: "2026-12-20T18:00",
    estimatedHours: 2,
    status: "TODO",
    url: "https://mystat.itstep.org/homework",
    notes: "Сдать .sql",
    remindInTg: true,
    ...overrides,
  };
}

function put(storage, body) {
  return saveTasks(storage, typeof body === "string" ? body : JSON.stringify(body), NOW);
}

test("saveTasks stores valid tasks and loadTasks returns them", async () => {
  const storage = createMemoryStorage();
  const saved = await put(storage, { code: CODE, tasks: [makeTask({ title: "  Лабораторная №4  ", extra: "drop me" })] });

  assert.deepEqual(saved, { status: 200, body: { ok: true, updatedAt: NOW.toISOString() } });

  const loaded = await loadTasks(storage, CODE);
  assert.equal(loaded.status, 200);
  assert.equal(loaded.body.updatedAt, NOW.toISOString());
  assert.deepEqual(loaded.body.tasks, [makeTask()]);
});

test("loadTasks returns an empty list for a code with no saved data", async () => {
  const loaded = await loadTasks(createMemoryStorage(), CODE);
  assert.deepEqual(loaded, { status: 200, body: { tasks: [], updatedAt: null } });
});

test("an empty task list is a valid save", async () => {
  const storage = createMemoryStorage();
  assert.equal((await put(storage, { code: CODE, tasks: [] })).status, 200);
  assert.deepEqual(storage.data.get(CODE).tasks, []);
});

test("a malformed sync code is rejected with 400 on read and write", async () => {
  const storage = createMemoryStorage();
  for (const code of [null, "", "ST-ABCD", "st-abcd-efgh-jkmn", "../../secret", 42]) {
    const read = await loadTasks(storage, code);
    assert.equal(read.status, 400, String(code));
    assert.match(read.body.error, /код синхронизации/);

    const write = await put(storage, { code, tasks: [] });
    assert.equal(write.status, 400, String(code));
  }
  assert.equal(storage.data.size, 0);
});

test("tasks must be an array", async () => {
  for (const tasks of [undefined, null, "[]", { 0: makeTask() }]) {
    const res = await put(createMemoryStorage(), { code: CODE, tasks });
    assert.equal(res.status, 400);
    assert.equal(res.body.error, "Поле tasks должно быть массивом задач.");
  }
});

test("an invalid task item is rejected with the shared validation message", async () => {
  const storage = createMemoryStorage();
  const emptyTitle = await put(storage, { code: CODE, tasks: [makeTask(), makeTask({ id: "st-2", title: "  " })] });
  assert.equal(emptyTitle.status, 400);
  assert.equal(emptyTitle.body.error, "Задача №2: Введите название задания.");

  const badHours = await put(storage, { code: CODE, tasks: [makeTask({ estimatedHours: 0 })] });
  assert.match(badHours.body.error, /^Задача №1 «Лабораторная №4»: Оценка трудозатрат/);

  const badDeadline = await put(storage, { code: CODE, tasks: [makeTask({ deadline: "2026-02-31T10:00" })] });
  assert.equal(badDeadline.body.error, "Задача №1 «Лабораторная №4»: Неверный формат даты дедлайна.");

  const brokenTasks = [
    null,
    "task",
    makeTask({ status: "LOST" }),
    makeTask({ id: 5 }),
    makeTask({ id: "" }),
    makeTask({ url: 5 }),
    makeTask({ id: "x".repeat(65) }),
    makeTask({ estimatedHours: "5" }),
    makeTask({ estimatedHours: true }),
    makeTask({ remindInTg: "no" }),
  ];
  for (const broken of brokenTasks) {
    const res = await put(storage, { code: CODE, tasks: [broken] });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /^Задача №1( «Лабораторная №4»)?: неверная структура задачи\.$/);
  }
  assert.equal(storage.data.size, 0);
});

test("the error names the task by its title so it can be found in the list", async () => {
  const longTitle = "Очень длинное название лабораторной работы по базам данных №12";
  const res = await put(createMemoryStorage(), { code: CODE, tasks: [makeTask({ title: longTitle, estimatedHours: 500 })] });
  assert.equal(res.status, 400);
  assert.match(res.body.error, /^Задача №1 «Очень длинное название лабораторной рабо…»: Оценка трудозатрат/);
});

test("duplicate task ids are rejected", async () => {
  const storage = createMemoryStorage();
  const res = await put(storage, { code: CODE, tasks: [makeTask(), makeTask({ title: "Другая задача" })] });
  assert.deepEqual(res, { status: 400, body: { error: "Задача №2 «Другая задача»: повторяющийся id." } });
  assert.equal(storage.data.size, 0);
});

test("too many tasks and too large bodies are rejected", async () => {
  const many = Array.from({ length: MAX_TASKS + 1 }, (_, i) => makeTask({ id: `st-${i}` }));
  const tooMany = await put(createMemoryStorage(), { code: CODE, tasks: many });
  assert.equal(tooMany.status, 400);
  assert.match(tooMany.body.error, /не больше 500/);

  const huge = await put(createMemoryStorage(), JSON.stringify({ code: CODE, tasks: [] }) + " ".repeat(MAX_BODY_BYTES));
  assert.equal(huge.status, 400);
  assert.match(huge.body.error, /слишком большой/);
});

test("a body that is not JSON is rejected", async () => {
  const res = await put(createMemoryStorage(), "{code: oops");
  assert.deepEqual(res, { status: 400, body: { error: "Тело запроса должно быть в формате JSON." } });
  assert.equal((await put(createMemoryStorage(), "null")).status, 400);
});

test("storage failures return 500 with a generic message", async (t) => {
  t.mock.method(console, "error", () => {});
  const broken = {
    read: async () => {
      throw new Error("token expired: secret details");
    },
    write: async () => {
      throw new Error("token expired: secret details");
    },
  };

  const read = await loadTasks(broken, CODE);
  const write = await put(broken, { code: CODE, tasks: [makeTask()] });
  for (const res of [read, write]) {
    assert.equal(res.status, 500);
    assert.equal(res.body.error, "Хранилище временно недоступно. Попробуйте позже.");
    assert.doesNotMatch(JSON.stringify(res.body), /secret|token/);
  }
  assert.equal(console.error.mock.callCount(), 2);
});
