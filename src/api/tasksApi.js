const TIMEOUT_MS = 8000;

class ApiError extends Error {
  constructor(message, offline) {
    super(message);
    this.name = "ApiError";
    this.offline = offline;
  }
}

async function requestJson(url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers: { Accept: "application/json", ...options.headers },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut = error.name === "TimeoutError";
    throw new ApiError(timedOut ? "Сервер не ответил за 8 секунд." : "Нет связи с сервером.", true);
  }

  const data = await response.json().catch(() => null);
  if (!data) {
    throw new ApiError("Сервер синхронизации недоступен.", true);
  }
  if (!response.ok) {
    throw new ApiError(data.error || `Ошибка сервера (${response.status}).`, false);
  }
  return data;
}

export function fetchServerTasks(code) {
  return requestJson(`/api/tasks?code=${encodeURIComponent(code)}`);
}

export function putServerTasks(code, tasks) {
  return requestJson("/api/tasks", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, tasks }),
  });
}
