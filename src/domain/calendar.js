import { addDays, startOfDay, toDateKey } from "./dates.js";

export const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

export function startOfWeek(date) {
  const day = startOfDay(date);
  return addDays(day, -((day.getDay() + 6) % 7));
}

/** Недели месяца с понедельника, включая дни соседних месяцев по краям. */
export function buildMonth(date) {
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  const weeks = [];
  for (let monday = startOfWeek(first); monday <= last; monday = addDays(monday, 7)) {
    weeks.push(
      Array.from({ length: 7 }, (_, index) => {
        const day = addDays(monday, index);
        return { key: toDateKey(day), date: day, inMonth: day.getMonth() === first.getMonth() };
      })
    );
  }
  return weeks;
}

export function groupByDay(tasks) {
  const byDay = {};
  for (const task of [...tasks].sort((a, b) => a.deadline.localeCompare(b.deadline))) {
    (byDay[task.deadline.slice(0, 10)] ??= []).push(task);
  }
  return byDay;
}
