import { TASK_STATUS } from "./planner.js";
import { addDays, toLocalDateTime } from "./dates.js";

export const REPEAT = { NONE: "NONE", WEEKLY: "WEEKLY", BIWEEKLY: "BIWEEKLY" };

export const REPEAT_LABELS = {
  [REPEAT.NONE]: "Не повторять",
  [REPEAT.WEEKLY]: "Каждую неделю",
  [REPEAT.BIWEEKLY]: "Раз в две недели",
};

const STEP_DAYS = { [REPEAT.WEEKLY]: 7, [REPEAT.BIWEEKLY]: 14 };

/**
 * Следующее задание серии. Срок сдвигается на целое число шагов вперёд от прошлого срока,
 * пока не окажется в будущем: сданное с опозданием задание не порождает уже просроченное.
 */
export function nextOccurrence(task, id, now = new Date()) {
  const step = STEP_DAYS[task.repeat];
  if (!step) return null;
  let deadline = addDays(new Date(task.deadline), step);
  while (deadline <= now) deadline = addDays(deadline, step);
  return {
    ...task,
    id,
    deadline: toLocalDateTime(deadline),
    status: TASK_STATUS.TODO,
    spentMinutes: 0,
    grade: null,
    completedAt: null,
    steps: task.steps.map((item) => ({ ...item, done: false })),
  };
}

/**
 * Меняет статус. Сданное задание серии само перестаёт повторяться, а эстафету принимает следующее,
 * поэтому повторное нажатие «сдано» не создаёт дубль.
 */
export function changeStatus(task, status, createId, now = new Date()) {
  if (status !== TASK_STATUS.DONE) {
    return { task: { ...task, status, completedAt: null }, next: null };
  }
  if (task.status === TASK_STATUS.DONE) return { task, next: null };
  const next = task.repeat === REPEAT.NONE ? null : nextOccurrence(task, createId(), now);
  return {
    task: { ...task, status, completedAt: now.toISOString(), repeat: REPEAT.NONE },
    next,
  };
}
