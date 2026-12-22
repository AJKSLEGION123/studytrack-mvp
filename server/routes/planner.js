import { Hono } from "hono";
import { limitAttempts } from "../auth/rateLimit.js";
import { requireUser } from "../auth/sessions.js";
import { readJson } from "../http.js";
import { applyChanges, loadPlanner } from "../plannerStore.js";

export function plannerRoutes({ db }) {
  const app = new Hono();
  app.use("*", requireUser(db));
  app.get("/", async (c) => c.json(await loadPlanner(db, c.get("user").id)));
  app.post("/changes", async (c) => {
    const { id } = c.get("user");
    await limitAttempts(db, { action: "changes", key: id, limit: 600, minutes: 15 });
    return c.json(await applyChanges(db, id, await readJson(c)));
  });
  return app;
}
