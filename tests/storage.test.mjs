import test from "node:test";
import assert from "node:assert/strict";
import { readJsonStorage, writeJsonStorage } from "../src/utils/storage.js";
import { restoreStoredTasks } from "../src/domain/validation.js";
import { formatDateRu, formatDeadlineCountdown } from "../src/domain/planner.js";

function withMockStorage(fn) {
  const store = new Map();
  const prev = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  try {
    fn(store);
  } finally {
    globalThis.localStorage = prev;
  }
}

test("readJsonStorage returns fallback on missing, corrupted, or invalid values", () => {
  withMockStorage((store) => {
    const fallback = [{ id: "demo" }];
    assert.deepEqual(readJsonStorage("missing", fallback, Array.isArray), fallback);

    store.set("broken", "{not-json");
    assert.deepEqual(readJsonStorage("broken", fallback, Array.isArray), fallback);

    store.set("wrong_type", JSON.stringify({ not: "array" }));
    assert.deepEqual(readJsonStorage("wrong_type", fallback, Array.isArray), fallback);
  });
});

test("writeJsonStorage serializes and readJsonStorage restores valid data", () => {
  withMockStorage(() => {
    const payload = [{ id: "t1", title: "Финальный проект" }];
    assert.equal(writeJsonStorage("tasks", payload), true);
    assert.deepEqual(readJsonStorage("tasks", [], Array.isArray), payload);
  });
});

test("restoreStoredTasks keeps an empty list and drops malformed tasks", () => {
  const demo = () => [{ id: "demo" }];
  const good = { id: "t1", title: "SQL", subject: "Базы данных", deadline: "2026-12-14T18:00", estimatedHours: 2, status: "TODO" };

  assert.deepEqual(restoreStoredTasks(null, demo), [{ id: "demo" }]);
  assert.deepEqual(restoreStoredTasks({ not: "array" }, demo), [{ id: "demo" }]);
  assert.deepEqual(restoreStoredTasks([], demo), []);
  assert.deepEqual(restoreStoredTasks([good, { id: "x", title: "old schema", status: "TODO" }, null], demo), [good]);
  assert.deepEqual(restoreStoredTasks([{ id: "x", deadline: "not-a-date" }], demo), [{ id: "demo" }]);
});

test("date formatters do not crash on a missing deadline", () => {
  assert.equal(formatDateRu(undefined), "—");
  assert.equal(formatDeadlineCountdown("not-a-date"), "—");
});
