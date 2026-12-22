const HOUR_MS = 3_600_000;

function pad(value) {
  return String(value).padStart(2, "0");
}

/** `Date` → местная строка `YYYY-MM-DD`. */
export function toDateKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** `Date` → местная строка `YYYY-MM-DDTHH:mm`, формат поля datetime-local. */
export function toLocalDateTime(date) {
  return `${toDateKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function addDays(date, days) {
  const next = new Date(date.getTime());
  next.setDate(next.getDate() + days);
  return next;
}

export function addHours(date, hours) {
  return new Date(date.getTime() + hours * HOUR_MS);
}

export function startOfDay(date) {
  const next = new Date(date.getTime());
  next.setHours(0, 0, 0, 0);
  return next;
}

export function hoursBetween(from, to) {
  return (to.getTime() - from.getTime()) / HOUR_MS;
}

function format(options) {
  const formatter = new Intl.DateTimeFormat("ru-RU", options);
  return (value) => {
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : formatter.format(date);
  };
}

export const formatDateTime = format({ weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const formatDay = format({ weekday: "short", day: "numeric", month: "long" });
export const formatFullDate = format({ day: "numeric", month: "long", year: "numeric" });
export const formatTime = format({ hour: "2-digit", minute: "2-digit" });
export const formatMonth = format({ month: "long", year: "numeric" });
export const formatShortDate = format({ day: "numeric", month: "short" });

const numberFormatter = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });

export function formatNumber(value) {
  return numberFormatter.format(value);
}

export function formatHours(hours) {
  return `${formatNumber(hours)} ч`;
}

const pluralRules = new Intl.PluralRules("ru-RU");

/** plural(3, "задание", "задания", "заданий") → "3 задания" */
export function plural(count, one, few, many) {
  const form = { one, few }[pluralRules.select(count)] ?? many;
  return `${count} ${form}`;
}
