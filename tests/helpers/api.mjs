import { createApp } from "../../server/app.js";
import { migrate } from "../../server/db/migrate.js";
import { createLocalDatabase } from "../../server/db/pglite.js";

const HOST = "studytrack.test";
const ORIGIN = `https://${HOST}`;
export const PASSWORD = "зимняя-сессия-26";

export async function createTestDatabase() {
  const db = await createLocalDatabase();
  await migrate(db);
  return db;
}

export function createTestApp(db, options = {}) {
  return createApp({ db, ...options });
}

/** Клиент с собственными cookie — как отдельный браузер. */
export function createClient(app) {
  const cookies = new Map();

  function saveCookies(response) {
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(";");
      const separator = pair.indexOf("=");
      const [name, value] = [pair.slice(0, separator), pair.slice(separator + 1)];
      if (value) cookies.set(name, value);
      else cookies.delete(name);
    }
  }

  async function send(method, path, body, headers = {}) {
    const response = await app.request(`${ORIGIN}${path}`, {
      method,
      headers: {
        Host: HOST,
        Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; "),
        ...(method === "GET" ? {} : { Origin: ORIGIN }),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    saveCookies(response);
    const isJson = (response.headers.get("content-type") ?? "").includes("json");
    return { status: response.status, headers: response.headers, body: isJson ? await response.json() : await response.text() };
  }

  return {
    cookies,
    get: (path, headers) => send("GET", path, undefined, headers),
    post: (path, body = {}, headers) => send("POST", path, body, headers),
    patch: (path, body) => send("PATCH", path, body),
    delete: (path, body) => send("DELETE", path, body),
  };
}

export async function registerClient(app, email, extra = {}) {
  const client = createClient(app);
  const account = { name: "Студент", email, password: PASSWORD, timeZone: "Asia/Almaty", ...extra };
  const { body, status } = await client.post("/api/auth/register", account);
  if (status !== 201) throw new Error(`register: ${status} ${JSON.stringify(body)}`);
  return Object.assign(client, { user: body.user, recoveryCode: body.recoveryCode });
}

export function createTask(extra = {}) {
  return {
    id: "t-1",
    title: "Лабораторная №4",
    subject: "Базы данных",
    deadline: "2026-12-24T18:00",
    estimatedHours: 2.5,
    spentMinutes: 0,
    status: "TODO",
    url: "",
    notes: "",
    remind: true,
    repeat: "NONE",
    steps: [],
    grade: null,
    completedAt: null,
    ...extra,
  };
}
