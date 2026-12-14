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

export const BUCKET_META = {
  [URGENCY_BUCKETS.OVERDUE]: { title: "Просрочено", priority: "CRITICAL" },
  [URGENCY_BUCKETS.TODAY]: { title: "Сегодня / Срочно", priority: "HIGH" },
  [URGENCY_BUCKETS.WEEK]: { title: "На этой неделе", priority: "MEDIUM" },
  [URGENCY_BUCKETS.LATER]: { title: "Позже", priority: "LOW" },
  [URGENCY_BUCKETS.DONE]: { title: "Завершено", priority: "LOW" },
};

/**
 * Classifies task urgency relative to `now` using deadline & effort buffer.
 */
export function classifyTaskUrgency(task, now = new Date()) {
  if (task.status === TASK_STATUS.DONE) {
    return URGENCY_BUCKETS.DONE;
  }

  const deadlineDate = new Date(task.deadline);
  const diffHours = (deadlineDate.getTime() - now.getTime()) / 3600000;
  const est = Number(task.estimatedHours) || 1;

  if (diffHours < 0 || diffHours <= est + 2) {
    return URGENCY_BUCKETS.OVERDUE;
  }

  const sameDay =
    deadlineDate.getFullYear() === now.getFullYear() &&
    deadlineDate.getMonth() === now.getMonth() &&
    deadlineDate.getDate() === now.getDate();

  if (sameDay || diffHours <= 24) {
    return URGENCY_BUCKETS.TODAY;
  }
  if (diffHours <= 24 * 7) {
    return URGENCY_BUCKETS.WEEK;
  }
  return URGENCY_BUCKETS.LATER;
}

export function formatDeadlineCountdown(deadlineIso, now = new Date()) {
  const target = new Date(deadlineIso);
  const diffMs = target.getTime() - now.getTime();
  if (Number.isNaN(diffMs)) return "—";
  const absHours = Math.round(Math.abs(diffMs) / 3600000);
  const days = Math.floor(absHours / 24);
  const remHours = absHours % 24;

  if (diffMs < 0) {
    if (days >= 1) return `просрочено на ${days} дн.`;
    return `просрочено на ${Math.max(1, absHours)} ч.`;
  }
  if (absHours < 1) return "меньше часа";
  if (absHours < 24) return `через ${absHours} ч.`;
  if (remHours === 0) return `через ${days} дн.`;
  return `через ${days} дн. ${remHours} ч.`;
}

export function formatDateRu(deadlineIso) {
  const d = new Date(deadlineIso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("ru-RU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function filterAndGroupTasks(tasks, filters = {}, now = new Date()) {
  const { subject = "ALL", status = "ALL", urgency = "ALL", query = "" } = filters;
  const q = query.trim().toLowerCase();

  const enriched = tasks
    .map((t) => ({
      ...t,
      bucket: classifyTaskUrgency(t, now),
    }))
    .filter((t) => {
      if (subject !== "ALL" && t.subject !== subject) return false;
      if (status !== "ALL" && t.status !== status) return false;
      if (urgency !== "ALL" && t.bucket !== urgency) return false;
      if (q) {
        const hay = `${t.title} ${t.subject} ${t.notes || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());

  const groups = {
    [URGENCY_BUCKETS.OVERDUE]: [],
    [URGENCY_BUCKETS.TODAY]: [],
    [URGENCY_BUCKETS.WEEK]: [],
    [URGENCY_BUCKETS.LATER]: [],
    [URGENCY_BUCKETS.DONE]: [],
  };

  for (const t of enriched) {
    groups[t.bucket].push(t);
  }
  return groups;
}

export function computeStats(tasks, now = new Date()) {
  let overdue = 0;
  let today = 0;
  let week = 0;
  let later = 0;
  let done = 0;
  let inProgress = 0;

  for (const t of tasks) {
    if (t.status === TASK_STATUS.IN_PROGRESS) inProgress += 1;
    const b = classifyTaskUrgency(t, now);
    if (b === URGENCY_BUCKETS.OVERDUE) overdue += 1;
    else if (b === URGENCY_BUCKETS.TODAY) today += 1;
    else if (b === URGENCY_BUCKETS.WEEK) week += 1;
    else if (b === URGENCY_BUCKETS.LATER) later += 1;
    else done += 1;
  }

  return { total: tasks.length, overdue, today, week, later, done, inProgress };
}
