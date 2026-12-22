import test from "node:test";
import assert from "node:assert/strict";
import { latestStart, remainingHours } from "../src/domain/planner.js";
import { buildStudyPlan, pickNextTask } from "../src/domain/schedule.js";

const now = new Date(2026, 11, 14, 14, 0);
const task = (id, deadline, estimatedHours, extra = {}) => ({ id, title: id, deadline, estimatedHours, spentMinutes: 0, status: "TODO", ...extra });
const layout = (plan) => plan.days.filter((day) => day.blocks.length).map((day) => [day.key.slice(5), ...day.blocks.map((b) => `${b.task.id}:${b.hours}`)]);

test("remainingHours subtracts logged time but keeps at least half an hour", () => {
  assert.equal(remainingHours(task("a", "2026-12-15T18:00", 3)), 3);
  assert.equal(remainingHours(task("a", "2026-12-15T18:00", 3, { spentMinutes: 90 })), 1.5);
  assert.equal(remainingHours(task("a", "2026-12-15T18:00", 3, { spentMinutes: 600 })), 0.5);
  assert.equal(remainingHours(task("a", "2026-12-15T18:00", 3, { status: "DONE" })), 0);
});

test("latestStart is the deadline minus remaining work and a two-hour buffer", () => {
  assert.deepEqual(latestStart(task("a", "2026-12-15T18:00", 3)), new Date(2026, 11, 15, 13, 0));
});

test("the plan fills days in deadline order within the daily limit", () => {
  const plan = buildStudyPlan([task("later", "2026-12-20T18:00", 4), task("sooner", "2026-12-16T18:00", 2)], { now, dailyHours: 3 });
  assert.deepEqual(layout(plan), [["12-14", "sooner:2", "later:1"], ["12-15", "later:3"]]);
  assert.deepEqual(plan.shortages, []);
  assert.equal(plan.totalHours, 6);
});

test("work is never planned after the deadline, and the missing hours are reported", () => {
  const plan = buildStudyPlan([task("big", "2026-12-15T12:00", 10)], { now, dailyHours: 3 });
  assert.deepEqual(layout(plan), [["12-14", "big:3"], ["12-15", "big:3"]]);
  assert.deepEqual(plan.shortages.map((s) => [s.task.id, s.hours]), [["big", 4]]);
});

test("a deadline early in the morning leaves no study time on that day", () => {
  const plan = buildStudyPlan([task("early", "2026-12-15T07:00", 5)], { now, dailyHours: 3 });
  assert.deepEqual(layout(plan), [["12-14", "early:3"]]);
  assert.equal(plan.shortages[0].hours, 2);
});

test("an overdue task comes first when nothing else suffers", () => {
  const tasks = [task("late", "2026-12-13T18:00", 2), task("friday", "2026-12-18T18:00", 3)];
  assert.deepEqual(layout(buildStudyPlan(tasks, { now, dailyHours: 3 })), [["12-14", "late:2", "friday:1"], ["12-15", "friday:2"]]);
  assert.equal(pickNextTask(tasks, { now, dailyHours: 3 }).id, "late");
});

test("an overdue task waits when it would break a deadline that can still be met", () => {
  const tasks = [task("late", "2026-12-13T18:00", 2), task("today", "2026-12-14T19:00", 3)];
  const plan = buildStudyPlan(tasks, { now, dailyHours: 3 });
  assert.deepEqual(layout(plan), [["12-14", "today:3"], ["12-15", "late:2"]]);
  assert.deepEqual(plan.shortages, []);
  assert.equal(pickNextTask(tasks, { now, dailyHours: 3 }).id, "today");
});

test("with equal deadlines the bigger task goes first", () => {
  const plan = buildStudyPlan([task("small", "2026-12-18T18:00", 1), task("big", "2026-12-18T18:00", 5)], { now, dailyHours: 3 });
  assert.equal(plan.days[0].blocks[0].task.id, "big");
});

test("pickNextTask also works beyond the plan and on an empty list", () => {
  assert.equal(pickNextTask([task("far", "2027-02-01T18:00", 5)], { now, dailyHours: 3 }).id, "far");
  assert.equal(pickNextTask([task("done", "2026-12-15T18:00", 5, { status: "DONE" })], { now, dailyHours: 3 }), null);
});

test("late in the evening today has less capacity than the daily limit", () => {
  const evening = new Date(2026, 11, 14, 21, 40);
  const plan = buildStudyPlan([task("a", "2026-12-16T18:00", 2)], { now: evening, dailyHours: 3 });
  assert.deepEqual(layout(plan), [["12-14", "a:1"], ["12-15", "a:1"]]);
  const night = buildStudyPlan([task("a", "2026-12-16T18:00", 2)], { now: new Date(2026, 11, 14, 23, 30), dailyHours: 3 });
  assert.deepEqual(layout(night), [["12-15", "a:2"]]);
});

test("late in the evening the task due tonight comes before the one due in a week", () => {
  const week = task("week", "2026-12-21T18:00", 3);
  const start = (hours, minutes, deadline) => {
    const options = { now: new Date(2026, 11, 14, hours, minutes), dailyHours: 3 };
    const tasks = [week, task("urgent", deadline, 1)];
    return { next: pickNextTask(tasks, options).id, plan: buildStudyPlan(tasks, options) };
  };
  const tonight = start(22, 40, "2026-12-14T23:59");
  assert.equal(tonight.next, "urgent");
  assert.deepEqual(tonight.plan.shortages, [], "79 минут до полуночи хватает на час работы");
  assert.equal(start(23, 5, "2026-12-15T08:00").next, "urgent");
  assert.equal(start(15, 0, "2026-12-14T15:25").next, "urgent");
  assert.equal(start(15, 0, "2026-12-14T15:25").plan.shortages[0].task.id, "urgent");
});

test("a deadline beyond the two-week horizon is not reported as a shortage", () => {
  const plan = buildStudyPlan([task("course", "2027-02-01T18:00", 80)], { now, dailyHours: 3 });
  assert.deepEqual(plan.shortages, []);
});
