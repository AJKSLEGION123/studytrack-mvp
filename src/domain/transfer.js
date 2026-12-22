import { STATUS_LABELS, TASK_STATUS } from "./planner.js";
import { findStoredTaskError, toStoredTask } from "./validation.js";

export const MAX_IMPORT_TASKS = 2000;

const COLUMNS = [
  { field: "title", title: "Название", aliases: ["название", "задание", "title"] },
  { field: "subject", title: "Предмет", aliases: ["предмет", "subject"] },
  { field: "deadline", title: "Дедлайн", aliases: ["дедлайн", "срок", "deadline"] },
  { field: "estimatedHours", title: "Часы", aliases: ["часы", "оценка часов", "hours", "estimatedhours"] },
  { field: "status", title: "Статус", aliases: ["статус", "status"] },
  { field: "url", title: "Ссылка", aliases: ["ссылка", "url"] },
  { field: "notes", title: "Заметка", aliases: ["заметка", "notes"] },
];
const STATUS_BY_LABEL = Object.fromEntries(Object.entries(STATUS_LABELS).map(([key, label]) => [label.toLowerCase(), key]));
const FORMULA_START = /^[=+\-@\t\r]/;

function csvCell(value) {
  const text = String(value ?? "");
  // Апостроф не даёт Excel выполнить ячейку как формулу. При импорте он убирается.
  const safe = FORMULA_START.test(text) ? `'${text}` : text;
  return /[",;\t\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Образец для тех, кто заполняет таблицу с нуля. */
export const CSV_TEMPLATE = [
  `\uFEFF${COLUMNS.map((column) => column.title).join(";")}`,
  "Лабораторная №5: индексы;Базы данных;25.12.2026 18:00;2,5;К выполнению;;Сдать файл .sql",
  "",
].join("\r\n");

export function tasksToCsv(tasks) {
  const rows = tasks.map((task) =>
    COLUMNS.map(({ field }) => {
      if (field === "deadline") return csvCell(task.deadline.replace("T", " "));
      return csvCell(field === "status" ? STATUS_LABELS[task.status] : task[field]);
    }).join(";")
  );
  // BOM нужен Excel, чтобы открыть кириллицу в UTF-8.
  return `\uFEFF${[COLUMNS.map((column) => column.title).join(";"), ...rows].join("\r\n")}\r\n`;
}

function parseCsv(text) {
  const firstLine = text.slice(0, text.search(/\r?\n|$/));
  const delimiter = [";", "\t", ","].reduce((best, char) =>
    firstLine.split(char).length > firstLine.split(best).length ? char : best
  );
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      rows.push([...row, cell]);
      row = [];
      cell = "";
    } else if (char !== "\r") cell += char;
  }
  rows.push([...row, cell]);
  // Номер строки — как в Excel: с заголовком и пустыми строками.
  return rows.map((cells, index) => ({ cells, line: index + 1 })).filter(({ cells }) => cells.some((value) => value.trim()));
}

/** Excel на русской Windows сохраняет CSV в windows-1251, остальные программы — в UTF-8. */
export function decodeText(buffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1251").decode(buffer);
  }
}

const TIME = "(?:[T ,]+(?:в +)?(\\d{1,2})[:.](\\d{2})(?::\\d{2})?)?";
const ISO_DATE = new RegExp(`^(\\d{4})-(\\d{2})-(\\d{2})${TIME}$`);
const RU_DATE = new RegExp(`^(\\d{1,2})\\.(\\d{1,2})\\.(\\d{4})${TIME}$`);

/**
 * Понимает `2026-12-25 18:00`, `25.12.2026 18:00`, `25.12.2026 в 18.00` и дату без времени (тогда срок 23:59).
 * Остальное возвращает как есть: проверка покажет строку в списке ошибок.
 */
export function parseDeadlineText(value) {
  const text = value.trim();
  const iso = ISO_DATE.exec(text);
  const ru = RU_DATE.exec(text);
  const parts = iso ? [iso[1], iso[2], iso[3], iso[4], iso[5]] : ru ? [ru[3], ru[2], ru[1], ru[4], ru[5]] : null;
  if (!parts) return text;
  const [year, month, day, hours = "23", minutes = "59"] = parts;
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}T${hours.padStart(2, "0")}:${minutes}`;
}

function rowsFromCsv(text) {
  const [header, ...rows] = parseCsv(text);
  const fields = (header?.cells ?? []).map((name) => COLUMNS.find((column) => column.aliases.includes(name.trim().toLowerCase()))?.field);
  if (!fields.includes("title") || !fields.includes("deadline")) {
    return { error: "В первой строке нужны столбцы «Название» и «Дедлайн»." };
  }
  return {
    lines: rows.map(({ line }) => line),
    rows: rows.map(({ cells }) => {
      const raw = {};
      fields.forEach((field, index) => {
        if (field) raw[field] = (cells[index] ?? "").trim().replace(/^'(?=[=+\-@])/, "");
      });
      return {
        ...raw,
        subject: raw.subject || "Без предмета",
        deadline: parseDeadlineText(raw.deadline ?? ""),
        estimatedHours: raw.estimatedHours ? Number(raw.estimatedHours.replace(",", ".")) : 2,
        status: STATUS_BY_LABEL[(raw.status ?? "").toLowerCase()] ?? TASK_STATUS.TODO,
      };
    }),
  };
}

function rowsFromJson(text) {
  try {
    const data = JSON.parse(text);
    const rows = Array.isArray(data) ? data : data?.tasks;
    return Array.isArray(rows) ? { rows, subjects: data?.subjects } : { error: "В файле нет списка заданий." };
  } catch {
    return { error: "Файл повреждён: это не JSON." };
  }
}

/**
 * Читает CSV или JSON. Возвращает готовые задания и список строк, которые не прошли проверку,
 * чтобы показать их до импорта.
 */
export function parseImport(text, fileName, createId) {
  const clean = text.replace(/^\uFEFF/, "");
  const isJson = fileName.toLowerCase().endsWith(".json") || /^\s*[[{]/.test(clean);
  const { rows, lines, subjects, error } = isJson ? rowsFromJson(clean) : rowsFromCsv(clean);
  if (error) return { error, tasks: [], subjects: [], problems: [] };
  if (rows.length > MAX_IMPORT_TASKS) {
    return { error: `В файле ${rows.length} строк. За один раз можно загрузить не больше ${MAX_IMPORT_TASKS}.`, tasks: [], subjects: [], problems: [] };
  }

  const tasks = [];
  const problems = [];
  rows.forEach((row, index) => {
    const task = { ...row, id: createId(), status: row?.status ?? TASK_STATUS.TODO };
    const problem = findStoredTaskError(task);
    if (problem) problems.push({ row: lines?.[index] ?? index + 1, title: String(row?.title ?? "").slice(0, 60), problem });
    else tasks.push(toStoredTask(task));
  });
  return { error: "", tasks, subjects: Array.isArray(subjects) ? subjects : [], problems };
}

export function exportToJson(tasks, subjects, now = new Date()) {
  return JSON.stringify({ app: "StudyTrack", exportedAt: now.toISOString(), subjects, tasks }, null, 2);
}
