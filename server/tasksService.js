import { isValidSyncCode } from "../src/domain/syncCode.js";
import { isStoredTask, normalizeTaskPayload, validateTaskInput } from "../src/domain/validation.js";

export const MAX_TASKS = 500;
export const MAX_BODY_BYTES = 1_000_000;
const MAX_ID_LENGTH = 64;
const MAX_LABEL_LENGTH = 40;

const BAD_CODE_ERROR = "Неверный код синхронизации. Формат: ST-XXXX-XXXX-XXXX.";
const STORAGE_ERROR = "Хранилище временно недоступно. Попробуйте позже.";

function reply(status, body) {
  return { status, body };
}

function hasOptionalType(task, field, type) {
  return task[field] === undefined || typeof task[field] === type;
}

function findTaskError(task) {
  if (
    !isStoredTask(task) ||
    task.id.length === 0 ||
    task.id.length > MAX_ID_LENGTH ||
    typeof task.estimatedHours !== "number" ||
    !hasOptionalType(task, "url", "string") ||
    !hasOptionalType(task, "notes", "string") ||
    !hasOptionalType(task, "remindInTg", "boolean")
  ) {
    return "неверная структура задачи.";
  }
  const { errors } = validateTaskInput(task);
  return Object.values(errors)[0] || "";
}

function taskLabel(task, index) {
  const title = typeof task?.title === "string" ? task.title.trim() : "";
  if (!title) return `№${index + 1}`;
  return `№${index + 1} «${title.length > MAX_LABEL_LENGTH ? `${title.slice(0, MAX_LABEL_LENGTH)}…` : title}»`;
}

function toStoredTask(task) {
  return { id: task.id, ...normalizeTaskPayload(task), status: task.status };
}

export async function loadTasks(storage, code) {
  if (!isValidSyncCode(code)) return reply(400, { error: BAD_CODE_ERROR });
  try {
    const saved = await storage.read(code);
    return reply(200, saved ?? { tasks: [], updatedAt: null });
  } catch (error) {
    console.error("loadTasks: storage read failed", error);
    return reply(500, { error: STORAGE_ERROR });
  }
}

export async function saveTasks(storage, rawBody, now = new Date()) {
  if (typeof rawBody !== "string" || new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
    return reply(400, { error: "Запрос слишком большой: не больше 1 МБ." });
  }

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return reply(400, { error: "Тело запроса должно быть в формате JSON." });
  }

  if (!body || typeof body !== "object" || !isValidSyncCode(body.code)) {
    return reply(400, { error: BAD_CODE_ERROR });
  }
  if (!Array.isArray(body.tasks)) {
    return reply(400, { error: "Поле tasks должно быть массивом задач." });
  }
  if (body.tasks.length > MAX_TASKS) {
    return reply(400, { error: `Слишком много задач: не больше ${MAX_TASKS}.` });
  }

  const ids = new Set();
  for (const [index, task] of body.tasks.entries()) {
    const error = findTaskError(task) || (ids.has(task.id) ? "повторяющийся id." : "");
    if (error) return reply(400, { error: `Задача ${taskLabel(task, index)}: ${error}` });
    ids.add(task.id);
  }

  const data = { tasks: body.tasks.map(toStoredTask), updatedAt: now.toISOString() };
  try {
    await storage.write(body.code, data);
  } catch (error) {
    console.error("saveTasks: storage write failed", error);
    return reply(500, { error: STORAGE_ERROR });
  }
  return reply(200, { ok: true, updatedAt: data.updatedAt });
}
