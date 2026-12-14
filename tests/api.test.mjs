import test from "node:test";
import assert from "node:assert/strict";
import healthApi, { getHealth } from "../api/health.js";
import { createTasksHandler } from "../api/tasks.js";

const CODE = "ST-ABCD-EFGH-JKMN";

function createMemoryStorage() {
  const data = new Map();
  return {
    read: async (code) => data.get(code) ?? null,
    write: async (code, value) => {
      data.set(code, value);
    },
  };
}

test("getHealth reports only whether the Blob token exists", () => {
  assert.deepEqual(getHealth({ BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_fake" }), { ok: true, storage: true });
  assert.deepEqual(getHealth({}), { ok: true, storage: false });
});

test("GET /api/health answers JSON and other methods get 405", async () => {
  const ok = await healthApi.fetch(new Request("http://localhost/api/health"));
  assert.equal(ok.status, 200);
  assert.equal(typeof (await ok.json()).storage, "boolean");

  const post = await healthApi.fetch(new Request("http://localhost/api/health", { method: "POST" }));
  assert.equal(post.status, 405);
});

test("tasks handler: PUT then GET round-trip through the storage", async () => {
  const handle = createTasksHandler(createMemoryStorage());
  const task = { id: "st-1", title: "Деплой", subject: "Vibe Coding", deadline: "2026-12-20T18:00", estimatedHours: 3, status: "IN_PROGRESS" };

  const saved = await handle(
    new Request("http://localhost/api/tasks", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: CODE, tasks: [task] }),
    })
  );
  assert.equal(saved.status, 200);
  assert.equal(saved.headers.get("cache-control"), "no-store");
  assert.equal((await saved.json()).ok, true);

  const loaded = await handle(new Request(`http://localhost/api/tasks?code=${CODE}`));
  const body = await loaded.json();
  assert.equal(loaded.status, 200);
  assert.equal(body.tasks[0].title, "Деплой");
  assert.equal(body.tasks[0].url, "");
});

test("tasks handler: bad code is 400 and other methods are 405", async () => {
  const handle = createTasksHandler(createMemoryStorage());

  const bad = await handle(new Request("http://localhost/api/tasks?code=nope"));
  assert.equal(bad.status, 400);
  assert.match((await bad.json()).error, /код синхронизации/);

  const del = await handle(new Request("http://localhost/api/tasks", { method: "DELETE" }));
  assert.equal(del.status, 405);
  assert.equal(del.headers.get("allow"), "GET, PUT");
});
