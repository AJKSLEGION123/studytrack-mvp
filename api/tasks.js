import { blobStorage } from "../server/blobStorage.js";
import { loadTasks, saveTasks } from "../server/tasksService.js";

function toResponse({ status, body }, headers = {}) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

export function createTasksHandler(storage) {
  return async function handleTasks(request) {
    if (request.method === "GET") {
      const code = new URL(request.url).searchParams.get("code");
      return toResponse(await loadTasks(storage, code));
    }
    if (request.method === "PUT") {
      return toResponse(await saveTasks(storage, await request.text()));
    }
    return toResponse(
      { status: 405, body: { error: "Метод не поддерживается. Используйте GET или PUT." } },
      { Allow: "GET, PUT" }
    );
  };
}

export default {
  fetch: createTasksHandler(blobStorage),
};
