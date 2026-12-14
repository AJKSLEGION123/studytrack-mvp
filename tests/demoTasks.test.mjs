import test from "node:test";
import assert from "node:assert/strict";
import { createDemoTasks } from "../src/data/demoTasks.js";
import { classifyTaskUrgency, URGENCY_BUCKETS } from "../src/domain/planner.js";

test("createDemoTasks writes deadlines in local time, not UTC", () => {
  const now = new Date(2026, 11, 14, 14, 28);
  const [first, second] = createDemoTasks(now);

  assert.equal(first.deadline, "2026-12-14T00:00");
  assert.equal(second.deadline, "2026-12-15T00:00");
  assert.equal(new Date(second.deadline).getTime(), new Date(2026, 11, 15, 0, 0).getTime());
});

test("demo tasks fill every urgency group at any time of day", () => {
  const expected = [
    URGENCY_BUCKETS.OVERDUE,
    URGENCY_BUCKETS.TODAY,
    URGENCY_BUCKETS.WEEK,
    URGENCY_BUCKETS.WEEK,
    URGENCY_BUCKETS.LATER,
    URGENCY_BUCKETS.DONE,
  ];

  for (const [hour, minute] of [[0, 0], [9, 30], [14, 28], [23, 59]]) {
    const now = new Date(2026, 11, 14, hour, minute);
    const buckets = createDemoTasks(now).map((t) => classifyTaskUrgency(t, now));
    assert.deepEqual(buckets, expected, `now = ${hour}:${minute}`);
  }
});
