const MAX_BODY_CHARS = 1_000_000;

export class HttpError extends Error {
  constructor(status, message, headers = {}) {
    super(message);
    this.status = status;
    this.headers = headers;
  }
}

// Postgres не хранит нулевой символ ни в text, ни в jsonb.
function rejectNullCharacter(key, value) {
  if (typeof value === "string" && value.includes("\0")) throw new HttpError(400, "В тексте есть недопустимый символ.");
  return value;
}

export async function readJson(c) {
  if (!c.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    throw new HttpError(415, "Отправьте данные в формате JSON.");
  }
  const text = await c.req.text();
  if (text.length > MAX_BODY_CHARS) throw new HttpError(413, "Запрос слишком большой: не больше 1 МБ.");
  let body;
  try {
    body = JSON.parse(text, rejectNullCharacter);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "Тело запроса должно быть в формате JSON.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new HttpError(400, "Тело запроса должно быть объектом JSON.");
  return body;
}

/** Бросает 400, если проверка вернула текст ошибки. */
export function assertValid(error) {
  if (error) throw new HttpError(400, error);
}

/** Браузер всегда шлёт Origin в изменяющих запросах. Чужой сайт получит отказ, даже если cookie дошла. */
export async function rejectForeignOrigin(c, next) {
  const origin = c.req.header("origin");
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method) && origin) {
    const host = URL.canParse(origin) ? new URL(origin).host : null;
    if (host !== c.req.header("host")) throw new HttpError(403, "Запрос с другого сайта отклонён.");
  }
  await next();
}
