import { handleSchedule } from "@vercel/schedules";
import { createProductionServices } from "../../server/production.js";
import { deleteExpired, sendDueReminders } from "../../server/reminders/sendDue.js";

const services = createProductionServices();

// У функции нет публичного адреса: её вызывает только планировщик Vercel раз в 15 минут (vercel.json).
export const POST = handleSchedule(async () => {
  const result = await sendDueReminders(services);
  await deleteExpired(services.db);
  console.log(`reminders: due ${result.due}, sent ${result.sent}`);
});
