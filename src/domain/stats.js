import { startOfWeek } from "./calendar.js";
import { addDays, toDateKey } from "./dates.js";
import { classifyTaskUrgency, isDone, remainingHours, URGENCY_BUCKETS } from "./planner.js";
import { subjectKey } from "./subjects.js";

const WEEKS_SHOWN = 8;

function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

function isOnTime(task) {
  return new Date(task.completedAt) <= new Date(task.deadline);
}

export function summarizeSubject(subject, tasks, now = new Date()) {
  const own = tasks.filter((task) => subjectKey(task.subject) === subjectKey(subject.name));
  const active = own.filter((task) => !isDone(task));
  return {
    ...subject,
    total: own.length,
    done: own.length - active.length,
    urgent: active.filter((task) =>
      [URGENCY_BUCKETS.OVERDUE, URGENCY_BUCKETS.TODAY].includes(classifyTaskUrgency(task, now))
    ).length,
    hoursLeft: active.reduce((sum, task) => sum + remainingHours(task), 0),
    hoursSpent: own.reduce((sum, task) => sum + task.spentMinutes / 60, 0),
    averageGrade: average(own.map((task) => task.grade).filter((grade) => grade !== null)),
  };
}

export function buildStatistics(tasks, subjects, now = new Date()) {
  const done = tasks.filter(isDone);
  const dated = done.filter((task) => task.completedAt);
  const onTime = dated.filter(isOnTime).length;
  const tracked = done.filter((task) => task.spentMinutes > 0);
  const trackedPlan = tracked.reduce((sum, task) => sum + task.estimatedHours, 0);
  const trackedFact = tracked.reduce((sum, task) => sum + task.spentMinutes / 60, 0);

  const thisWeek = startOfWeek(now);
  const weeks = Array.from({ length: WEEKS_SHOWN }, (_, index) => {
    const start = addDays(thisWeek, (index - WEEKS_SHOWN + 1) * 7);
    const end = addDays(start, 7);
    const count = dated.filter((task) => {
      const at = new Date(task.completedAt);
      return at >= start && at < end;
    }).length;
    return { key: toDateKey(start), start, count };
  });

  return {
    total: tasks.length,
    done: done.length,
    dated: dated.length,
    onTime,
    onTimeRate: dated.length ? onTime / dated.length : null,
    averageGrade: average(tasks.map((task) => task.grade).filter((grade) => grade !== null)),
    hoursSpent: tasks.reduce((sum, task) => sum + task.spentMinutes / 60, 0),
    /** Во сколько раз факт расходится с оценкой: 1.5 значит «работа длится в полтора раза дольше». */
    estimateRatio: trackedPlan > 0 ? trackedFact / trackedPlan : null,
    weeks,
    subjects: subjects.map((subject) => summarizeSubject(subject, tasks, now)),
  };
}
