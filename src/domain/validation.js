import { TASK_STATUS } from "./planner.js";

const KNOWN_STATUSES = Object.values(TASK_STATUS);
const TELEGRAM_HANDLE = /^@[A-Za-z0-9_]{5,32}$/;

/**
 * Validates task form inputs and returns field-level Russian error messages.
 */
export function validateTaskInput(input) {
  const errors = {};
  const title = (input.title || "").trim();
  const subject = (input.subject || "").trim();
  const deadline = (input.deadline || "").trim();
  const url = (input.url || "").trim();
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
    const parsed = new Date(deadline);
    if (Number.isNaN(parsed.getTime())) {
      errors.deadline = "Неверный формат даты дедлайна.";
    } else if (parsed.getFullYear() < 2024 || parsed.getFullYear() > 2035) {
      errors.deadline = "Укажите реальный год дедлайна (2024–2035).";
    }
  }

  if (Number.isNaN(hours) || hours < 0.5 || hours > 100) {
    errors.estimatedHours = "Оценка трудозатрат должна быть от 0.5 до 100 часов.";
  }

  if (url) {
    try {
      const parsedUrl = new URL(url);
      if (!["http:", "https:"].includes(parsedUrl.protocol)) {
        errors.url = "Ссылка должна начинаться с http:// или https://";
      }
    } catch {
      errors.url = "Некорректный формат ссылки (пример: https://mystat.itstep.org).";
    }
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
