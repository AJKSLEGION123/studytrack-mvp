import test from "node:test";
import assert from "node:assert/strict";
import { createTasksHandler } from "../api/tasks.js";

const CODE = "ST-TEST-2345-6789";
const OTHER_CODE = "ST-ABCD-EFGH-JKMN";
const TASK = {
  id: "st-1",
  title: "Лабораторная №4",
  subject: "Базы данных",
  deadline: "2026-12-24T18:00",
  estimatedHours: 2,
  status: "TODO",
};

function createMemoryStorage() {
  const data = new Map();
  return {
    read: async (code) => data.get(code) ?? null,
    write: async (code, value) => {
      data.set(code, value);
    },
  };
}

function get(handle, code) {
  return handle(new Request(`http://localhost/api/tasks?code=${code}`));
}

function put(handle, code, tasks) {
  return handle(
    new Request("http://localhost/api/tasks", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, tasks }),
    })
  );
}

test("backend: a code that never saved gets an empty list and updatedAt null", async () => {
  const handle = createTasksHandler(createMemoryStorage());
  const response = await get(handle, CODE);

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { tasks: [], updatedAt: null });
});

test("backend: GET returns the same updatedAt that PUT answered", async () => {
  const handle = createTasksHandler(createMemoryStorage());
  const saved = await (await put(handle, CODE, [TASK])).json();
  const loaded = await (await get(handle, CODE)).json();

  assert.equal(saved.ok, true);
  assert.match(saved.updatedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.equal(loaded.updatedAt, saved.updatedAt);
  assert.deepEqual(loaded.tasks, [{ ...TASK, url: "", notes: "", remindInTg: false }]);
});

test("backend: a rejected PUT leaves the saved list unchanged", async () => {
  const handle = createTasksHandler(createMemoryStorage());
  await put(handle, CODE, [TASK]);
  const before = await (await get(handle, CODE)).json();

  const rejected = await put(handle, CODE, [{ ...TASK, estimatedHours: 0 }]);
  assert.equal(rejected.status, 400);
  assert.deepEqual(await rejected.json(), {
    error: "Задача №1 «Лабораторная №4»: Оценка трудозатрат должна быть от 0.5 до 100 часов.",
  });
  assert.deepEqual(await (await get(handle, CODE)).json(), before);
});

test("backend: an unknown status is rejected and the error names the task", async () => {
  const handle = createTasksHandler(createMemoryStorage());
  const response = await put(handle, CODE, [{ ...TASK, status: "FINISHED" }]);

  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, "Задача №1 «Лабораторная №4»: неверная структура задачи.");
});

test("backend: a task without a title is named by its number only", async () => {
  const handle = createTasksHandler(createMemoryStorage());
  const response = await put(handle, CODE, [TASK, { ...TASK, id: "st-2", title: "" }]);

  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, "Задача №2: Введите название задания.");
});

test("backend: saving under one code does not touch another code", async () => {
  const handle = createTasksHandler(createMemoryStorage());
  await put(handle, CODE, [TASK]);
  await put(handle, OTHER_CODE, [{ ...TASK, id: "st-9", title: "Другая задача" }]);

  const first = await (await get(handle, CODE)).json();
  const second = await (await get(handle, OTHER_CODE)).json();
  assert.deepEqual(first.tasks.map((task) => task.title), ["Лабораторная №4"]);
  assert.deepEqual(second.tasks.map((task) => task.title), ["Другая задача"]);
});

test("backend: DELETE gets 405 with the allowed methods", async () => {
  const handle = createTasksHandler(createMemoryStorage());
  const response = await handle(new Request(`http://localhost/api/tasks?code=${CODE}`, { method: "DELETE" }));

  assert.equal(response.status, 405);
  assert.equal(response.headers.get("allow"), "GET, PUT");
  assert.equal((await response.json()).error, "Метод не поддерживается. Используйте GET или PUT.");
});
