import { formatDateTime } from "./dates.js";

export const TASK_STATUS = {
  TODO: "TODO",
  IN_PROGRESS: "IN_PROGRESS",
  DONE: "DONE",
};

export const STATUS_LABELS = {
  [TASK_STATUS.TODO]: "К выполнению",
  [TASK_STATUS.IN_PROGRESS]: "В работе",
  [TASK_STATUS.DONE]: "Сдано",
};

export const URGENCY_BUCKETS = {
  OVERDUE: "OVERDUE",
  TODAY: "TODAY",
  WEEK: "WEEK",
  LATER: "LATER",
  DONE: "DONE",
};

export const BUCKET_TITLES = {
  [URGENCY_BUCKETS.OVERDUE]: "Горит",
  [URGENCY_BUCKETS.TODAY]: "Сдать за сутки",
  [URGENCY_BUCKETS.WEEK]: "Ближайшие 7 дней",
  [URGENCY_BUCKETS.LATER]: "Позже",
  [URGENCY_BUCKETS.DONE]: "Сдано",
};

/** Запас, который добавляется к оценке часов: на отправку, правки и сюрпризы. */
export const BUFFER_HOURS = 2;
const MIN_REMAINING_HOURS = 0.5;

export function isDone(task) {
  return task.status === TASK_STATUS.DONE;
}

/** Сколько часов работы осталось: оценка минус записанное время, но не меньше получаса. */
export function remainingHours(task) {
  if (isDone(task)) return 0;
  const estimate = Number(task.estimatedHours) || 1;
  const spent = (Number(task.spentMinutes) || 0) / 60;
  return Math.max(estimate - spent, MIN_REMAINING_HOURS);
}

/** Последний момент, когда ещё можно сесть за работу и успеть с запасом. */
export function latestStart(task) {
  return new Date(new Date(task.deadline).getTime() - (remainingHours(task) + BUFFER_HOURS) * 3600000);
}

export function classifyTaskUrgency(task, now = new Date()) {
  if (isDone(task)) return URGENCY_BUCKETS.DONE;

  const diffHours = (new Date(task.deadline).getTime() - now.getTime()) / 3600000;
  if (Number.isNaN(diffHours) || diffHours <= remainingHours(task) + BUFFER_HOURS) {
    return URGENCY_BUCKETS.OVERDUE;
  }
  if (diffHours <= 24) return URGENCY_BUCKETS.TODAY;
  if (diffHours <= 24 * 7) return URGENCY_BUCKETS.WEEK;
  return URGENCY_BUCKETS.LATER;
}

export function formatDeadlineCountdown(deadlineIso, now = new Date()) {
  const diffMs = new Date(deadlineIso).getTime() - now.getTime();
  if (Number.isNaN(diffMs)) return "—";
  const absHours = Math.floor(Math.abs(diffMs) / 3600000);
  const days = Math.floor(absHours / 24);
  const remHours = absHours % 24;
  const amount = absHours < 24 ? `${absHours} ч.` : `${days} дн.${remHours === 0 ? "" : ` ${remHours} ч.`}`;

  if (diffMs < 0) {
    return absHours < 1 ? "просрочено меньше чем на час" : `просрочено на ${amount}`;
  }
  return absHours < 1 ? "меньше часа" : `через ${amount}`;
}

export const formatDateRu = formatDateTime;

function searchable(text) {
  return text.toLowerCase().replaceAll("ё", "е");
}

function byDeadline(a, b) {
  return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
}

export function filterAndGroupTasks(tasks, filters = {}, now = new Date()) {
  const { subject = "ALL", status = "ALL", urgency = "ALL", query = "" } = filters;
  const q = searchable(query.trim());

  const enriched = tasks
    .map((t) => ({ ...t, bucket: classifyTaskUrgency(t, now) }))
    .filter((t) => {
      if (subject !== "ALL" && t.subject !== subject) return false;
      if (status !== "ALL" && t.status !== status) return false;
      if (urgency !== "ALL" && t.bucket !== urgency) return false;
      return !q || searchable(`${t.title} ${t.subject} ${t.notes || ""}`).includes(q);
    })
    .sort(byDeadline);

  const groups = Object.fromEntries(Object.values(URGENCY_BUCKETS).map((bucket) => [bucket, []]));
  for (const t of enriched) groups[t.bucket].push(t);
  groups[URGENCY_BUCKETS.DONE].reverse();
  return groups;
}

export function computeStats(tasks, now = new Date()) {
  const stats = { total: tasks.length, overdue: 0, today: 0, week: 0, later: 0, done: 0, inProgress: 0 };
  const field = {
    [URGENCY_BUCKETS.OVERDUE]: "overdue",
    [URGENCY_BUCKETS.TODAY]: "today",
    [URGENCY_BUCKETS.WEEK]: "week",
    [URGENCY_BUCKETS.LATER]: "later",
    [URGENCY_BUCKETS.DONE]: "done",
  };
  for (const t of tasks) {
    if (t.status === TASK_STATUS.IN_PROGRESS) stats.inProgress += 1;
    stats[field[classifyTaskUrgency(t, now)]] += 1;
  }
  return stats;
}
