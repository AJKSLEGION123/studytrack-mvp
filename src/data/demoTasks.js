import { TASK_STATUS } from "../domain/planner.js";

export const SUBJECT_COLORS = {
  "AI Core": "var(--subject-blue)",
  "Vibe Coding": "var(--subject-cyan)",
  "Product Start": "var(--subject-terra)",
  "HTML & CSS": "var(--subject-violet)",
  "Базы данных": "var(--subject-green)",
};

const DEFAULT_SUBJECT_COLOR = "var(--subject-default)";

export function getSubjectColor(subject) {
  return SUBJECT_COLORS[subject] || DEFAULT_SUBJECT_COLOR;
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function toLocalDateTime(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function createDemoTasks(now = new Date()) {
  function offsetIso(hoursOffset) {
    const base = new Date(now.getTime());
    base.setMinutes(0, 0, 0);
    base.setTime(base.getTime() + hoursOffset * 3600000);
    return toLocalDateTime(base);
  }

  return [
    {
      id: "st-1",
      title: "Кликабельный прототип MVP (ссылка Figma)",
      subject: "Product Start",
      deadline: offsetIso(-14),
      estimatedHours: 2,
      status: TASK_STATUS.TODO,
      url: "https://mystat.itstep.org/homework",
      notes: "Открыть доступ по ссылке и переотправить на проверку преподавателю.",
      remindInTg: true,
    },
    {
      id: "st-2",
      title: "Финальный проект: деплой StudyTrack на Vercel",
      subject: "Vibe Coding",
      deadline: offsetIso(10),
      estimatedHours: 3,
      status: TASK_STATUS.IN_PROGRESS,
      url: "https://mystat.itstep.org/homework",
      notes: "GitHub с историей коммитов, README.md, REFLECTION.md и 4–6 функций MVP.",
      remindInTg: true,
    },
    {
      id: "st-3",
      title: "Работа с AI-ассистентом в коде (часть 2)",
      subject: "AI Core",
      deadline: offsetIso(72),
      estimatedHours: 3,
      status: TASK_STATUS.IN_PROGRESS,
      url: "https://mystat.itstep.org/homework",
      notes: "Расширить DeadlinePlanner: статусы, фильтрация, JSON-хранилище и 3 E2E сценария.",
      remindInTg: true,
    },
    {
      id: "st-4",
      title: "Лабораторная №4: SQL-запросы и индексы",
      subject: "Базы данных",
      deadline: offsetIso(110),
      estimatedHours: 2.5,
      status: TASK_STATUS.TODO,
      url: "",
      notes: "Сдать файл .sql и скриншоты выполнения запросов в PostgreSQL.",
      remindInTg: false,
    },
    {
      id: "st-6",
      title: "Курсовой проект: схема БД учебного портала",
      subject: "Базы данных",
      deadline: offsetIso(300),
      estimatedHours: 6,
      status: TASK_STATUS.TODO,
      url: "",
      notes: "Согласовать ER-диаграмму с преподавателем до начала реализации.",
      remindInTg: false,
    },
    {
      id: "st-5",
      title: "Каталог книг на CSS Grid (адаптив)",
      subject: "HTML & CSS",
      deadline: offsetIso(240),
      estimatedHours: 2,
      status: TASK_STATUS.DONE,
      url: "https://mystat.itstep.org/homework",
      notes: "Сдано и находится на проверке.",
      remindInTg: false,
    },
  ];
}
