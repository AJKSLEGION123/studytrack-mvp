import { TASK_STATUS } from "./planner.js";
import { REPEAT } from "./repeat.js";
import { SUBJECT_COLOR_KEYS } from "./subjects.js";

const DEADLINE_FORMAT = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}$/;
const ID_FORMAT = /^[A-Za-z0-9_-]{1,64}$/;
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/;
const MIN_DEADLINE_YEAR = 2024;
const MAX_DEADLINE_YEAR = 2035;

export const LIMITS = {
  title: 120,
  subject: 60,
  teacher: 80,
  notes: 1000,
  url: 2048,
  steps: 30,
  stepTitle: 120,
  spentMinutes: 60_000,
  maxGrade: 12,
};

function parseDeadline(value) {
  const match = DEADLINE_FORMAT.exec(value);
  if (!match) return null;
  const parsed = new Date(value);
  const isSameDay =
    parsed.getFullYear() === Number(match[1]) &&
    parsed.getMonth() + 1 === Number(match[2]) &&
    parsed.getDate() === Number(match[3]);
  return isSameDay ? parsed : null;
}

/** Нулевой символ и половинки эмодзи база не примет, поэтому они убираются. */
function cleanText(value) {
  return typeof value === "string" ? value.replace(/[\0\p{Cs}]/gu, "").trim() : "";
}

/** Длина в символах, как её считает Postgres: для JavaScript «👍» — это два. */
const lengthOf = (text) => [...text].length;

function toGrade(value) {
  return value === null || value === undefined || value === "" ? null : Number(value);
}

function normalizeSteps(steps) {
  if (!Array.isArray(steps)) return [];
  return steps
    .map((step) => ({ id: String(step?.id ?? ""), title: cleanText(step?.title), done: Boolean(step?.done) }))
    .filter((step) => step.title);
}

/** Приводит поля формы, импорта или старого localStorage к одному виду. */
export function normalizeTaskPayload(payload) {
  const source = payload ?? {};
  return {
    title: cleanText(source.title),
    subject: cleanText(source.subject),
    deadline: cleanText(source.deadline).replace(/^(.{16}):\d{2}$/, "$1"),
    estimatedHours: Number(source.estimatedHours),
    spentMinutes: Math.round(Number(source.spentMinutes ?? 0)),
    url: cleanText(source.url),
    notes: cleanText(source.notes),
    remind: Boolean(source.remind ?? source.remindInTg ?? true),
    repeat: source.repeat ?? REPEAT.NONE,
    steps: normalizeSteps(source.steps),
    grade: toGrade(source.grade),
  };
}

function urlError(url) {
  if (url.length > LIMITS.url) return `Ссылка не длиннее ${LIMITS.url} символов.`;
  if (!url) return "";
  try {
    return ["http:", "https:"].includes(new URL(url).protocol) ? "" : "Ссылка должна начинаться с http:// или https://";
  } catch {
    return "Некорректный формат ссылки (пример: https://mystat.itstep.org).";
  }
}

function deadlineError(deadline) {
  if (!deadline) return "Выберите дату и время дедлайна.";
  const parsed = parseDeadline(deadline);
  if (!parsed) return "Неверный формат даты дедлайна.";
  const year = parsed.getFullYear();
  return year < MIN_DEADLINE_YEAR || year > MAX_DEADLINE_YEAR
    ? `Укажите реальный год дедлайна (${MIN_DEADLINE_YEAR}–${MAX_DEADLINE_YEAR}).`
    : "";
}

function stepsError(steps) {
  if (steps.length > LIMITS.steps) return `Не больше ${LIMITS.steps} шагов в одном задании.`;
  if (steps.some((step) => lengthOf(step.title) > LIMITS.stepTitle)) return `Шаг не длиннее ${LIMITS.stepTitle} символов.`;
  if (steps.some((step) => !ID_FORMAT.test(step.id))) return "У шага неверный id.";
  return "";
}

/** Проверяет поля задания. Одни и те же правила работают в форме, при импорте и на сервере. */
export function validateTaskInput(input) {
  const task = normalizeTaskPayload(input);
  const errors = {};

  if (!task.title) errors.title = "Введите название задания.";
  else if (lengthOf(task.title) < 3 || lengthOf(task.title) > LIMITS.title) {
    errors.title = `Название должно быть от 3 до ${LIMITS.title} символов.`;
  }

  if (!task.subject) errors.subject = "Укажите предмет.";
  else if (lengthOf(task.subject) > LIMITS.subject) errors.subject = `Название предмета не длиннее ${LIMITS.subject} символов.`;

  if (!(task.estimatedHours >= 0.5 && task.estimatedHours <= 100)) {
    errors.estimatedHours = "Оценка трудозатрат должна быть от 0,5 до 100 часов.";
  }
  if (!(task.spentMinutes >= 0 && task.spentMinutes <= LIMITS.spentMinutes)) {
    errors.spentMinutes = "Потраченное время должно быть от 0 до 1000 часов.";
  }
  if (lengthOf(task.notes) > LIMITS.notes) errors.notes = `Заметка не длиннее ${LIMITS.notes} символов.`;
  if (!Object.values(REPEAT).includes(task.repeat)) errors.repeat = "Неизвестный вариант повтора.";
  if (task.grade !== null && !(Number.isInteger(task.grade) && task.grade >= 1 && task.grade <= LIMITS.maxGrade)) {
    errors.grade = `Оценка — целое число от 1 до ${LIMITS.maxGrade}.`;
  }

  for (const [field, error] of [
    ["deadline", deadlineError(task.deadline)],
    ["url", urlError(task.url)],
    ["steps", stepsError(task.steps)],
  ]) {
    if (error) errors[field] = error;
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}

export function isValidId(id) {
  return typeof id === "string" && ID_FORMAT.test(id);
}

function isInstantOrNull(value) {
  if (value === null) return true;
  if (typeof value !== "string" || !ISO_INSTANT.test(value) || Number.isNaN(Date.parse(value))) return false;
  // 30 февраля JavaScript молча превращает во 2 марта, а база отвергает.
  return new Date(value).toISOString().slice(0, 10) === value.slice(0, 10);
}

/** Полная запись задания: поля формы плюс id, статус и момент сдачи. */
export function toStoredTask(task) {
  return {
    id: task.id,
    ...normalizeTaskPayload(task),
    status: task.status,
    completedAt: task.status === TASK_STATUS.DONE ? (task.completedAt ?? null) : null,
  };
}

export function findStoredTaskError(task) {
  if (
    !task ||
    typeof task !== "object" ||
    !isValidId(task.id) ||
    !Object.values(TASK_STATUS).includes(task.status) ||
    !isInstantOrNull(task.completedAt ?? null)
  ) {
    return "Неверная структура задания.";
  }
  return Object.values(validateTaskInput(task).errors)[0] ?? "";
}

export function normalizeSubject(subject) {
  return {
    id: subject?.id,
    name: cleanText(subject?.name),
    color: subject?.color,
    teacher: cleanText(subject?.teacher),
  };
}

export function findSubjectError(input) {
  const subject = normalizeSubject(input);
  if (!isValidId(subject.id) || !SUBJECT_COLOR_KEYS.includes(subject.color)) return "Неверная структура предмета.";
  if (!subject.name) return "Введите название предмета.";
  if (lengthOf(subject.name) > LIMITS.subject) return `Название предмета не длиннее ${LIMITS.subject} символов.`;
  if (lengthOf(subject.teacher) > LIMITS.teacher) return `Имя преподавателя не длиннее ${LIMITS.teacher} символов.`;
  return "";
}

/** Читает задания из localStorage: битые записи пропускает, старые дополняет новыми полями. */
export function restoreStoredTasks(stored) {
  if (!Array.isArray(stored)) return [];
  return stored.filter((task) => !findStoredTaskError(task)).map(toStoredTask);
}
