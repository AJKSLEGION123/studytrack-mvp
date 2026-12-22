import { addDays, addHours, hoursBetween, startOfDay, toDateKey } from "./dates.js";
import { isDone, latestStart, remainingHours } from "./planner.js";

const DAY_STARTS_AT = 8;
const DAY_ENDS_AT = 23;
const STEP = 0.5;

function floorToStep(hours) {
  return Math.floor(hours / STEP + 1e-9) * STEP;
}

function ceilToStep(hours) {
  return Math.ceil(hours / STEP - 1e-9) * STEP;
}

function createDay(now, index, dailyHours) {
  const midnight = addDays(startOfDay(now), index);
  const start = index === 0 ? new Date(Math.max(now, addHours(midnight, DAY_STARTS_AT))) : addHours(midnight, DAY_STARTS_AT);
  const end = addHours(midnight, DAY_ENDS_AT);
  const hoursLeft = Math.max(hoursBetween(start, end), 0);
  return {
    key: toDateKey(midnight),
    date: midnight,
    start,
    end,
    limit: dailyHours,
    capacity: floorToStep(Math.min(dailyHours, hoursLeft)),
    used: 0,
    blocks: [],
  };
}

/** Свободные часы дня. Для срока внутри дня считается только время до срока, даже если он позже конца занятий. */
function freeHours(day, deadline) {
  if (!deadline) return floorToStep(Math.max(day.capacity - day.used, 0));
  const isDueTonight = deadline > day.end && toDateKey(deadline) === day.key;
  const end = isDueTonight ? deadline : new Date(Math.min(day.end, deadline));
  return floorToStep(Math.max(Math.min(day.limit, hoursBetween(day.start, end)) - day.used, 0));
}

function place(task, days, deadline) {
  let left = ceilToStep(remainingHours(task));
  for (const day of days) {
    if (left <= 0) break;
    const hours = Math.min(left, freeHours(day, deadline));
    if (hours <= 0) continue;
    day.blocks.push({ task, hours });
    day.used += hours;
    left -= hours;
  }
  return left;
}

/** Раскладывает задания в заданном порядке. `missing` — часы, которые не поместились до срока. */
function layOut(items, { now, dailyHours, horizon }) {
  const days = Array.from({ length: horizon }, (_, index) => createDay(now, index, dailyHours));
  const horizonEnd = addDays(startOfDay(now), horizon);
  const shortages = [];
  for (const { task, deadline } of items) {
    const isOverdue = deadline <= now;
    const left = place(task, days, isOverdue ? null : deadline);
    if (left > 0 && !isOverdue && deadline < horizonEnd) shortages.push({ task, hours: left });
  }
  return { days, shortages, missing: shortages.reduce((sum, { hours }) => sum + hours, 0) };
}

/**
 * План на ближайшие дни. Первым идёт задание с ближайшим сроком (правило EDF): если план вообще существует,
 * такой порядок его находит, поэтому «не помещается» — это реальная нехватка времени, а не неудачная раскладка.
 *
 * Просроченные задания стоят первыми, пока из-за них не срывается то, что ещё можно сдать вовремя.
 * Если срывается, они уходят в свободное время после остальных.
 */
export function buildStudyPlan(tasks, { now = new Date(), dailyHours = 3, horizon = 14 } = {}) {
  const active = tasks
    .filter((task) => !isDone(task))
    .map((task) => ({ task, deadline: new Date(task.deadline) }))
    .sort((a, b) => a.deadline - b.deadline || remainingHours(b.task) - remainingHours(a.task));
  const upcoming = active.filter((item) => item.deadline > now);
  const overdue = active.filter((item) => item.deadline <= now);

  const options = { now, dailyHours, horizon };
  const overdueFirst = layOut([...overdue, ...upcoming], options);
  const overdueLast = layOut([...upcoming, ...overdue], options);
  const { days, shortages } = overdueFirst.missing > overdueLast.missing ? overdueLast : overdueFirst;

  return {
    days: days.map(({ key, date, capacity, used, blocks }) => ({ key, date, capacity: Math.max(capacity, used), used, blocks })),
    shortages,
    totalHours: active.reduce((sum, { task }) => sum + remainingHours(task), 0),
  };
}

/**
 * С чего начать: первое задание плана. Задание, которое уже не помещается, важнее, если его срок не позже:
 * вечером в плане на сегодня места нет, но сдать к полуночи ещё можно.
 * Дальше горизонта плана — то, за которое раньше других пора садиться.
 */
export function pickNextTask(tasks, { now = new Date(), ...options } = {}) {
  const { days, shortages } = buildStudyPlan(tasks, { now, ...options });
  const planned = days.find((day) => day.blocks.length);
  const first = planned?.blocks[0].task;
  const urgent = shortages[0]?.task;
  if (urgent) {
    const isFirstSooner = first && new Date(first.deadline) > now && new Date(first.deadline) <= new Date(urgent.deadline);
    const isDueByThen = !planned || new Date(urgent.deadline) < addDays(planned.date, 1);
    if (!isFirstSooner && isDueByThen) return urgent;
  }
  if (first) return first;
  return tasks.filter((task) => !isDone(task)).sort((a, b) => latestStart(a) - latestStart(b))[0] ?? null;
}
