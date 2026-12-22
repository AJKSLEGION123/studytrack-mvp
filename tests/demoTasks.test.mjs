import test from "node:test";
import assert from "node:assert/strict";
import { createDemoSubjects, createDemoTasks } from "../src/data/demoTasks.js";
import { classifyTaskUrgency, URGENCY_BUCKETS } from "../src/domain/planner.js";
import { missingSubjects } from "../src/domain/subjects.js";
import { findStoredTaskError } from "../src/domain/validation.js";

test("createDemoTasks writes deadlines in local time, not UTC", () => {
  const [overdue, today] = createDemoTasks(new Date(2026, 11, 14, 14, 28));
  assert.equal(overdue.deadline, "2026-12-13T18:00");
  assert.equal(today.deadline, "2026-12-14T23:59");

  const [, tomorrow] = createDemoTasks(new Date(2026, 11, 14, 21, 0));
  assert.equal(tomorrow.deadline, "2026-12-15T12:00");
});

test("demo tasks fill every urgency group at any time of day", () => {
  const expected = [
    URGENCY_BUCKETS.OVERDUE,
    URGENCY_BUCKETS.TODAY,
    URGENCY_BUCKETS.WEEK,
    URGENCY_BUCKETS.WEEK,
    URGENCY_BUCKETS.LATER,
    URGENCY_BUCKETS.DONE,
    URGENCY_BUCKETS.DONE,
    URGENCY_BUCKETS.DONE,
  ];

  for (const [hour, minute] of [[0, 0], [9, 30], [14, 59], [15, 0], [23, 59]]) {
    const now = new Date(2026, 11, 14, hour, minute);
    const buckets = createDemoTasks(now).map((t) => classifyTaskUrgency(t, now));
    assert.deepEqual(buckets, expected, `now = ${hour}:${minute}`);
  }
});

test("demo data passes the same checks as user data and has every subject", () => {
  const tasks = createDemoTasks(new Date(2026, 11, 22, 16, 0));
  assert.deepEqual(tasks.map(findStoredTaskError).filter(Boolean), []);
  assert.deepEqual(missingSubjects(tasks, createDemoSubjects(), () => "new"), []);
});
