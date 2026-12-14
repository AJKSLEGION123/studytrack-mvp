import test from "node:test";
import assert from "node:assert/strict";
import { createDemoTasks } from "../src/data/demoTasks.js";

test("createDemoTasks writes deadlines in local time, not UTC", () => {
  const now = new Date(2026, 11, 14, 14, 28);
  const [first, second] = createDemoTasks(now);

  assert.equal(first.deadline, "2026-12-14T00:00");
  assert.equal(second.deadline, "2026-12-14T19:00");
  assert.equal(new Date(second.deadline).getTime(), new Date(2026, 11, 14, 19, 0).getTime());
});
