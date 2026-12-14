import { isValidSyncCode } from "../src/domain/syncCode.js";
import { isStoredTask, normalizeTaskPayload, validateTaskInput } from "../src/domain/validation.js";

export const MAX_TASKS = 500;
export const MAX_BODY_BYTES = 1_000_000;
const MAX_ID_LENGTH = 64;

const BAD_CODE_ERROR = "Неверный код синхронизации. Формат: ST-XXXX-XXXX-XXXX.";
const STORAGE_ERROR = "Хранилище временно недоступно. Попробуйте позже.";

function reply(status, body) {
  return { status, body };
}

function hasOptionalString(task, field) {
  return task[field] === undefined || typeof task[field] === "string";
}

function findTaskError(task) {
  if (
    !isStoredTask(task) ||
    task.id.length > MAX_ID_LENGTH ||
    !hasOptionalString(task, "url") ||
    !hasOptionalString(task, "notes")
  ) {
    return "неверная структура задачи.";
  }
  const { errors } = validateTaskInput(task);
  return Object.values(errors)[0] || "";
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

  for (const [index, task] of body.tasks.entries()) {
    const error = findTaskError(task);
    if (error) return reply(400, { error: `Задача №${index + 1}: ${error}` });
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
