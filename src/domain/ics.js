const encoder = new TextEncoder();
const MAX_LINE_BYTES = 73;
const EVENT_MINUTES = 30;

function escapeText(value) {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n?|\n/g, "\\n");
}

function utcStamp(date) {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** RFC 5545 ограничивает строку 75 байтами. Режем по символам, чтобы не разорвать кириллицу. */
function fold(line) {
  const parts = [];
  let part = "";
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > MAX_LINE_BYTES) {
      parts.push(part);
      part = "";
      bytes = 0;
    }
    part += char;
    bytes += size;
  }
  return [...parts, part].join("\r\n ");
}

/**
 * Собирает файл iCalendar. `deadlineAt` — момент срока (Date), поэтому часовой пояс решает тот, кто вызывает.
 */
export function buildCalendarFile(tasks, { remindHours = 24, now = new Date() } = {}) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//StudyTrack//RU", "CALSCALE:GREGORIAN", "X-WR-CALNAME:StudyTrack"];
  for (const task of tasks) {
    const start = new Date(task.deadlineAt.getTime() - EVENT_MINUTES * 60000);
    const details = [task.subject, `Оценка: ${task.estimatedHours} ч`, task.notes, task.url].filter(Boolean).join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${task.id}@studytrack`,
      `DTSTAMP:${utcStamp(now)}`,
      `DTSTART:${utcStamp(start)}`,
      `DTEND:${utcStamp(task.deadlineAt)}`,
      `SUMMARY:${escapeText(`Сдать: ${task.title}`)}`,
      `DESCRIPTION:${escapeText(details)}`
    );
    if (task.remind) {
      lines.push(
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${escapeText(task.title)}`,
        `TRIGGER;RELATED=END:-PT${remindHours}H`,
        "END:VALARM"
      );
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
