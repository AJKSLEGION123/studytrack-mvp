import { mkdir } from "node:fs/promises";
import { getRequestListener } from "@hono/node-server";
import { generateVAPIDKeys } from "web-push";
import { createApp } from "../server/app.js";
import { migrate } from "../server/db/migrate.js";
import { createLocalDatabase } from "../server/db/pglite.js";
import { createPushSender } from "../server/reminders/push.js";

async function createLocalApi(directory) {
  if (directory) await mkdir(directory, { recursive: true });
  const db = await createLocalDatabase(directory);
  await migrate(db);
  const { publicKey, privateKey } = generateVAPIDKeys();
  return createApp({ db, push: createPushSender({ VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey }) });
}

/** Плагин Vite: `npm run dev` и `npm run preview` отвечают на /api тем же кодом, что и Vercel. */
export function localApi({ directory } = {}) {
  let listener;
  function attach(server) {
    server.middlewares.use(async (request, response, next) => {
      if (!request.url.startsWith("/api/")) return next();
      listener ??= createLocalApi(directory).then((app) => getRequestListener(app.fetch));
      return (await listener)(request, response);
    });
  }
  return { name: "studytrack-local-api", configureServer: attach, configurePreviewServer: attach };
}
