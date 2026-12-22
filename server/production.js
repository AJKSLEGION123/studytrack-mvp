import { createNeonDatabase } from "./db/neon.js";
import { createPushSender } from "./reminders/push.js";
import { createTelegramBot } from "./reminders/telegram.js";

/** Боевые зависимости: база Neon, ключи web push и (если задан токен) бот Telegram. */
export function createProductionServices(env = process.env) {
  if (!env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  return {
    db: createNeonDatabase(env.DATABASE_URL),
    push: createPushSender(env),
    telegram: createTelegramBot(env),
  };
}
