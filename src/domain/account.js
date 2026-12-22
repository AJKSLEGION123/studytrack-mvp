const EMAIL_FORMAT = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
const COMMON_PASSWORDS = new Set([
  "12345678", "123456789", "1234567890", "qwertyui", "qwerty123", "qwertyuiop", "password", "password1",
  "11111111", "00000000", "87654321", "йцукенгш", "iloveyou", "1q2w3e4r", "studytrack",
]);

export const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;
export const REMIND_HOURS = [3, 12, 24, 48];
export const REMIND_LABELS = { 3: "За 3 часа", 12: "За 12 часов", 24: "За сутки", 48: "За двое суток" };

export function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function emailError(value) {
  const email = normalizeEmail(value);
  if (!email) return "Введите email.";
  return email.length <= 254 && EMAIL_FORMAT.test(email) ? "" : "Проверьте email. Пример: name@example.com.";
}

export function passwordError(password, email = "") {
  if (typeof password !== "string" || password.length < PASSWORD_MIN) return `Придумайте пароль не короче ${PASSWORD_MIN} символов.`;
  if (password.length > PASSWORD_MAX) return `Пароль не длиннее ${PASSWORD_MAX} символов.`;
  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower) || new Set(password).size < 3) return "Этот пароль слишком простой. Добавьте слова или цифры.";
  if (email && lower === normalizeEmail(email)) return "Пароль не должен совпадать с email.";
  return "";
}

export function nameError(value) {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name) return "Введите имя.";
  return name.length <= 60 ? "" : "Имя не длиннее 60 символов.";
}

// Сокращения вроде CTT и смещения вроде +05:00 браузер понимает, а Postgres нет или понимает иначе.
const TIME_ZONE_NAME = /^(UTC|[A-Za-z_]+(\/[A-Za-z0-9_+-]+)+)$/;

export function isTimeZone(value) {
  if (typeof value !== "string" || value.length > 64 || !TIME_ZONE_NAME.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Проверяет настройки аккаунта. Возвращает первую ошибку или пустую строку. */
export function settingsError({ name, group, dailyHours, remindHours, timeZone }) {
  if (nameError(name)) return nameError(name);
  if (typeof group !== "string" || group.trim().length > 30) return "Группа не длиннее 30 символов.";
  if (!(typeof dailyHours === "number" && dailyHours >= 0.5 && dailyHours <= 16)) {
    return "Время на учёбу в день — от 0,5 до 16 часов.";
  }
  if (!REMIND_HOURS.includes(remindHours)) return "Выберите, за сколько напоминать.";
  if (!isTimeZone(timeZone)) return "Неизвестный часовой пояс.";
  return "";
}

export function initials(name) {
  const letters = name.trim().split(/\s+/).slice(0, 2).map((word) => word[0] ?? "");
  return letters.join("").toUpperCase() || "?";
}
