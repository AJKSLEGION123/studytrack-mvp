const TIMEOUT_MS = 15_000;

let shownUserId = "";

/** Чьи данные сейчас на экране. Сервер сверяет это с cookie: в соседней вкладке мог войти другой человек. */
export function setShownUser(user) {
  shownUserId = user?.id ?? "";
}

/** status = 0 означает, что ответа не было: нет сети или вышло время. */
export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.status = status;
  }
}

async function request(method, path, body) {
  const hasBody = body !== undefined;
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(hasBody && { "Content-Type": "application/json" }),
        ...(shownUserId && { "X-StudyTrack-User": shownUserId }),
      },
      body: hasBody ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new ApiError("Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(data?.error ?? `Сервер ответил ошибкой ${response.status}. Попробуйте позже.`, response.status);
  }
  if (!data) throw new ApiError("Сервер прислал непонятный ответ. Попробуйте позже.", 502);
  return data;
}

export const api = {
  get: (path) => request("GET", path),
  post: (path, body = {}) => request("POST", path, body),
  patch: (path, body) => request("PATCH", path, body),
  delete: (path, body) => request("DELETE", path, body),
};
