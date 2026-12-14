import test from "node:test";
import assert from "node:assert/strict";
import { fetchServerTasks, putServerTasks } from "../src/api/tasksApi.js";

async function withFetch(fakeFetch, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = fakeFetch;
  try {
    await fn();
  } finally {
    globalThis.fetch = original;
  }
}

test("fetchServerTasks calls GET /api/tasks with the encoded code", async () => {
  let calledUrl = "";
  await withFetch(async (url) => {
    calledUrl = url;
    return Response.json({ tasks: [], updatedAt: null });
  }, async () => {
    assert.deepEqual(await fetchServerTasks("ST-ABCD-EFGH-JKMN"), { tasks: [], updatedAt: null });
  });
  assert.equal(calledUrl, "/api/tasks?code=ST-ABCD-EFGH-JKMN");
});

test("putServerTasks sends PUT with a JSON body", async () => {
  let sent;
  await withFetch(async (url, options) => {
    sent = { url, method: options.method, body: JSON.parse(options.body) };
    return Response.json({ ok: true, updatedAt: "2026-12-14T10:00:00.000Z" });
  }, async () => {
    await putServerTasks("ST-ABCD-EFGH-JKMN", [{ id: "st-1" }]);
  });
  assert.deepEqual(sent, { url: "/api/tasks", method: "PUT", body: { code: "ST-ABCD-EFGH-JKMN", tasks: [{ id: "st-1" }] } });
});

test("network failures and non-JSON answers count as offline", async () => {
  await withFetch(async () => {
    throw new TypeError("Failed to fetch");
  }, async () => {
    await assert.rejects(fetchServerTasks("ST-ABCD-EFGH-JKMN"), { message: "Нет связи с сервером.", offline: true });
  });

  await withFetch(async () => new Response("<!doctype html>", { status: 404 }), async () => {
    await assert.rejects(fetchServerTasks("ST-ABCD-EFGH-JKMN"), { message: "Сервер синхронизации недоступен.", offline: true });
  });
});

test("a server rejection keeps the server's Russian message", async () => {
  await withFetch(async () => Response.json({ error: "Задача №1: Введите название задания." }, { status: 400 }), async () => {
    await assert.rejects(putServerTasks("ST-ABCD-EFGH-JKMN", [{}]), {
      message: "Задача №1: Введите название задания.",
      offline: false,
    });
  });
});
