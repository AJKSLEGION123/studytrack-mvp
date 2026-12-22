import { formatHours } from "../../src/domain/dates.js";
import { formatDeadlineCountdown } from "../../src/domain/planner.js";

function describe({ title, subject, hours, kind, deadlineAt }, now) {
  const left = formatDeadlineCountdown(deadlineAt, now).replace(/^меньше часа$/, "меньше чем через час");
  const work = `работы примерно на ${formatHours(hours)}`;
  return kind === "start"
    ? `Пора начинать: ${title} (${subject}). Срок ${left}, ${work}.`
    : `${title} (${subject}). Срок ${left}, ${work}.`;
}

// Push-сервисы и Telegram принимают около 4 КБ, поэтому длинный список сокращается.
const MAX_LINES = 5;

/** Собирает одно сообщение на все задания, чтобы не слать пять уведомлений подряд. */
export function buildReminder(items, now) {
  const lines = items.slice(0, MAX_LINES).map((item) => describe(item, now));
  if (items.length > MAX_LINES) lines.push(`И ещё ${items.length - MAX_LINES}. Остальные сроки — в приложении.`);
  const [first] = items;
  const single = first.kind === "start" ? "Пора начинать" : "Скоро сдавать";
  return {
    title: items.length > 1 ? `Скоро сдавать: ${items.length}` : single,
    body: lines.join("\n"),
    text: lines.join("\n\n"),
    url: items.length > 1 ? "/app" : `/app?task=${encodeURIComponent(first.taskId)}`,
  };
}
