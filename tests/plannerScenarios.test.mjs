import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyTaskUrgency,
  computeStats,
  filterAndGroupTasks,
  formatDateRu,
  formatDeadlineCountdown,
  TASK_STATUS,
  URGENCY_BUCKETS,
} from "../src/domain/planner.js";

const now = new Date(2026, 11, 14, 14, 0);
const task = (id, deadline, estimatedHours, status = TASK_STATUS.TODO, extra = {}) => ({
  id,
  title: `Задача ${id}`,
  subject: "AI Core",
  deadline,
  estimatedHours,
  status,
  ...extra,
});

test("сценарий 1 (стандартный): сводка по смешанному списку задач", () => {
  const tasks = [
    task("a", "2026-12-14T13:00", 1),
    task("b", "2026-12-14T23:00", 2, TASK_STATUS.IN_PROGRESS),
    task("c", "2026-12-18T10:00", 2, TASK_STATUS.IN_PROGRESS),
    task("d", "2027-01-10T10:00", 6),
    task("e", "2026-12-10T10:00", 2, TASK_STATUS.DONE),
  ];
  assert.deepEqual(computeStats(tasks, now), {
    total: 5,
    overdue: 1,
    today: 1,
    week: 1,
    later: 1,
    done: 1,
    inProgress: 2,
  });
});

test("сценарий 2 (стандартный): фильтр по предмету, поиск без учёта регистра и сортировка", () => {
  const t1 = task("t1", "2026-12-20T10:00", 2, TASK_STATUS.TODO, { title: "Лабораторная по RAG" });
  const t2 = task("t2", "2026-12-16T10:00", 2, TASK_STATUS.TODO, { title: "Эссе по этике ИИ" });
  const t3 = task("t3", "2026-12-17T10:00", 2, TASK_STATUS.IN_PROGRESS, { title: "Лабораторная по агентам" });
  const t4 = task("t4", "2026-12-15T10:00", 2, TASK_STATUS.TODO, { title: "Лабораторная №4", subject: "Базы данных" });

  const groups = filterAndGroupTasks([t1, t2, t3, t4], { subject: "AI Core", query: "  ЛАБОРАТОРНАЯ " }, now);

  assert.deepEqual(groups.WEEK.map((t) => t.id), ["t3", "t1"]);
  for (const bucket of ["OVERDUE", "TODAY", "LATER", "DONE"]) assert.equal(groups[bucket].length, 0);
});

test("сценарий 3 (негативный): дата не в формате ISO не роняет форматтеры", () => {
  assert.equal(formatDeadlineCountdown("31.12.2026 23:59", now), "—");
  assert.equal(formatDateRu("31.12.2026 23:59"), "—");
});

test("сценарий 4 (негативный): нечитаемый дедлайн не уходит молча в «Позже»", () => {
  const broken = task("x", "завтра", 2);
  assert.equal(classifyTaskUrgency(broken, now), URGENCY_BUCKETS.OVERDUE);
  assert.equal(computeStats([broken], now).later, 0);
});

test("сценарий 5 (граничный): минимальная оценка 0.5 ч ровно на пороге «критично»", () => {
  assert.equal(classifyTaskUrgency(task("m", "2026-12-14T16:30", 0.5), now), URGENCY_BUCKETS.OVERDUE);
  assert.equal(classifyTaskUrgency(task("m", "2026-12-14T16:31", 0.5), now), URGENCY_BUCKETS.TODAY);
});

test("обратный отсчёт не завышает оставшееся время", () => {
  assert.equal(formatDeadlineCountdown("2026-12-14T14:30", now), "меньше часа");
  assert.equal(formatDeadlineCountdown("2026-12-14T16:30", now), "через 2 ч.");
  assert.equal(formatDeadlineCountdown("2026-12-15T13:40", now), "через 23 ч.");
  assert.equal(formatDeadlineCountdown("2026-12-15T14:00", now), "через 1 дн.");
});

test("просрочка показана так же подробно, как будущий срок", () => {
  assert.equal(formatDeadlineCountdown("2026-12-14T13:50", now), "просрочено меньше чем на час");
  assert.equal(formatDeadlineCountdown("2026-12-14T11:00", now), "просрочено на 3 ч.");
  assert.equal(formatDeadlineCountdown("2026-12-12T15:00", now), "просрочено на 1 дн. 23 ч.");
  assert.equal(formatDeadlineCountdown("2026-12-12T14:00", now), "просрочено на 2 дн.");
});

test("поиск не различает ё и е", () => {
  const tree = task("y", "2026-12-20T10:00", 2, TASK_STATUS.TODO, { title: "Ёлка для группы", subject: "Кураторский час" });
  const plain = task("z", "2026-12-20T10:00", 2, TASK_STATUS.TODO, { title: "Еще одна задача" });
  const found = (query) => Object.values(filterAndGroupTasks([tree, plain], { query }, now)).flat().map((t) => t.id);

  assert.deepEqual(found("елка"), ["y"]);
  assert.deepEqual(found("ещё"), ["z"]);
});
