// Запускается на Vercel перед сборкой: применяет миграции и подключает вебхук бота.
import { migrate } from "../server/db/migrate.js";
import { createProductionServices } from "../server/production.js";

if (process.env.VERCEL_ENV === "production") {
  const { db, telegram } = createProductionServices();
  const applied = await migrate(db);
  console.log(applied.length ? `Миграции применены: ${applied.join(", ")}` : "Новых миграций нет.");

  if (telegram) {
    await telegram.setWebhook(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}/api/telegram/webhook`);
    console.log(`Вебхук бота @${await telegram.getUsername()} подключён.`);
  }
} else {
  console.log("Не production: миграции пропущены.");
}
