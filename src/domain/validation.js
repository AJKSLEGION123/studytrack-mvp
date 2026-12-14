import { TASK_STATUS } from "./planner.js";

const KNOWN_STATUSES = Object.values(TASK_STATUS);
const TELEGRAM_HANDLE = /^@[A-Za-z0-9_]{5,32}$/;
const DEADLINE_FORMAT = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(:\d{2})?$/;
const MIN_DEADLINE_YEAR = 2024;
const MAX_DEADLINE_YEAR = 2035;
const MAX_NOTES_LENGTH = 1000;
const MAX_URL_LENGTH = 2048;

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

/**
 * Validates task form inputs and returns field-level Russian error messages.
 */
export function validateTaskInput(input) {
  const errors = {};
  const title = (input.title || "").trim();
  const subject = (input.subject || "").trim();
  const deadline = (input.deadline || "").trim();
  const url = (input.url || "").trim();
  const notes = (input.notes || "").trim();
  const hours = Number(input.estimatedHours);

  if (!title) {
    errors.title = "Введите название задания.";
  } else if (title.length < 3 || title.length > 120) {
    errors.title = "Название должно быть от 3 до 120 символов.";
  }

  if (!subject) {
    errors.subject = "Укажите предмет.";
  } else if (subject.length > 60) {
    errors.subject = "Название предмета не длиннее 60 символов.";
  }

  if (!deadline) {
    errors.deadline = "Выберите дату и время дедлайна.";
  } else {
    const parsed = parseDeadline(deadline);
    if (!parsed) {
      errors.deadline = "Неверный формат даты дедлайна.";
    } else if (parsed.getFullYear() < MIN_DEADLINE_YEAR || parsed.getFullYear() > MAX_DEADLINE_YEAR) {
      errors.deadline = `Укажите реальный год дедлайна (${MIN_DEADLINE_YEAR}–${MAX_DEADLINE_YEAR}).`;
    }
  }

  if (Number.isNaN(hours) || hours < 0.5 || hours > 100) {
    errors.estimatedHours = "Оценка трудозатрат должна быть от 0.5 до 100 часов.";
  }

  if (url.length > MAX_URL_LENGTH) {
    errors.url = `Ссылка не длиннее ${MAX_URL_LENGTH} символов.`;
  } else if (url) {
    try {
      const parsedUrl = new URL(url);
      if (!["http:", "https:"].includes(parsedUrl.protocol)) {
        errors.url = "Ссылка должна начинаться с http:// или https://";
      }
    } catch {
      errors.url = "Некорректный формат ссылки (пример: https://mystat.itstep.org).";
    }
  }

  if (notes.length > MAX_NOTES_LENGTH) {
    errors.notes = `Заметка не длиннее ${MAX_NOTES_LENGTH} символов.`;
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function normalizeTaskPayload(payload) {
  return {
    title: (payload.title || "").trim(),
    subject: (payload.subject || "").trim(),
    deadline: (payload.deadline || "").trim(),
    estimatedHours: Number(payload.estimatedHours),
    url: (payload.url || "").trim(),
    notes: (payload.notes || "").trim(),
    remindInTg: Boolean(payload.remindInTg),
  };
}

export function validateTelegramHandle(handle) {
  return TELEGRAM_HANDLE.test((handle || "").trim())
    ? ""
    : "Укажите username в формате @username: 5–32 латинские буквы, цифры или _.";
}

export function isStoredTask(task) {
  return (
    Boolean(task) &&
    typeof task.id === "string" &&
    typeof task.title === "string" &&
    typeof task.subject === "string" &&
    typeof task.deadline === "string" &&
    !Number.isNaN(new Date(task.deadline).getTime()) &&
    Number.isFinite(Number(task.estimatedHours)) &&
    KNOWN_STATUSES.includes(task.status)
  );
}

export function restoreStoredTasks(stored, createFallback) {
  if (!Array.isArray(stored)) return createFallback();
  const valid = stored.filter(isStoredTask);
  return stored.length > 0 && valid.length === 0 ? createFallback() : valid;
}
