import test from "node:test";
import assert from "node:assert/strict";
import { readJsonStorage, writeJsonStorage } from "../src/utils/storage.js";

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
