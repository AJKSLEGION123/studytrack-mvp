import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyTaskUrgency,
  computeStats,
  filterAndGroupTasks,
  formatDeadlineCountdown,
  TASK_STATUS,
  URGENCY_BUCKETS,
} from "../src/domain/planner.js";

test("classifyTaskUrgency detects overdue, today, week, later, and done", () => {
  const now = new Date("2026-12-02T12:00:00Z");

  assert.equal(
    classifyTaskUrgency({ deadline: "2026-12-02T10:00:00Z", estimatedHours: 1, status: TASK_STATUS.TODO }, now),
    URGENCY_BUCKETS.OVERDUE
  );
  assert.equal(
    classifyTaskUrgency({ deadline: "2026-12-02T19:00:00Z", estimatedHours: 2, status: TASK_STATUS.TODO }, now),
    URGENCY_BUCKETS.TODAY
  );
  assert.equal(
    classifyTaskUrgency({ deadline: "2026-12-06T12:00:00Z", estimatedHours: 2, status: TASK_STATUS.IN_PROGRESS }, now),
    URGENCY_BUCKETS.WEEK
  );
  assert.equal(
    classifyTaskUrgency({ deadline: "2026-12-15T12:00:00Z", estimatedHours: 2, status: TASK_STATUS.TODO }, now),
    URGENCY_BUCKETS.LATER
  );
  assert.equal(
    classifyTaskUrgency({ deadline: "2026-12-01T10:00:00Z", estimatedHours: 2, status: TASK_STATUS.DONE }, now),
    URGENCY_BUCKETS.DONE
  );
});

test("filterAndGroupTasks filters by subject, status, and search query", () => {
  const now = new Date("2026-12-02T12:00:00Z");
  const tasks = [
    { id: "1", title: "Deploy MVP", subject: "Vibe Coding", deadline: "2026-12-02T19:00:00Z", estimatedHours: 2, status: TASK_STATUS.IN_PROGRESS, notes: "Vercel" },
    { id: "2", title: "SQL Lab", subject: "Базы данных", deadline: "2026-12-08T12:00:00Z", estimatedHours: 2, status: TASK_STATUS.TODO, notes: "Postgres" },
  ];

  const grouped = filterAndGroupTasks(tasks, { subject: "Vibe Coding", query: "vercel" }, now);
  assert.equal(grouped.TODAY.length, 1);
  assert.equal(grouped.WEEK.length, 0);

  const stats = computeStats(tasks, now);
  assert.deepEqual(stats, { total: 2, overdue: 0, today: 1, week: 1, later: 0, done: 0, inProgress: 1 });
  assert.match(formatDeadlineCountdown("2026-12-02T10:00:00Z", now), /просрочено/);
});

test("classifyTaskUrgency boundaries with local deadlines from datetime-local", () => {
  const now = new Date(2026, 11, 14, 14, 0);
  const bucket = (deadline) => classifyTaskUrgency({ deadline, estimatedHours: 2, status: TASK_STATUS.TODO }, now);

  assert.equal(bucket("2026-12-14T13:00"), URGENCY_BUCKETS.OVERDUE);
  assert.equal(bucket("2026-12-14T18:00"), URGENCY_BUCKETS.OVERDUE);
  assert.equal(bucket("2026-12-14T18:01"), URGENCY_BUCKETS.TODAY);
  assert.equal(bucket("2026-12-15T14:00"), URGENCY_BUCKETS.TODAY);
  assert.equal(bucket("2026-12-15T14:01"), URGENCY_BUCKETS.WEEK);
  assert.equal(bucket("2026-12-21T14:00"), URGENCY_BUCKETS.WEEK);
  assert.equal(bucket("2026-12-21T14:01"), URGENCY_BUCKETS.LATER);
  assert.equal(formatDeadlineCountdown("2026-12-14T23:00", now), "через 9 ч.");
  assert.equal(formatDeadlineCountdown("2026-12-17T17:00", now), "через 3 дн. 3 ч.");
});
