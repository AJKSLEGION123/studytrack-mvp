import { addDays, startOfDay, toLocalDateTime } from "../domain/dates.js";
import { TASK_STATUS } from "../domain/planner.js";
import { REPEAT } from "../domain/repeat.js";
import { toStoredTask } from "../domain/validation.js";

export function createDemoSubjects() {
  return [
    { id: "sb-1", name: "Product Start", color: "terra", teacher: "" },
    { id: "sb-2", name: "Vibe Coding", color: "cyan", teacher: "" },
    { id: "sb-3", name: "AI Core", color: "blue", teacher: "" },
    { id: "sb-4", name: "Базы данных", color: "green", teacher: "" },
    { id: "sb-5", name: "HTML & CSS", color: "violet", teacher: "" },
  ];
}

function steps(id, titles, doneCount = 0) {
  return titles.map((title, index) => ({ id: `${id}-${index + 1}`, title, done: index < doneCount }));
}

export function createDemoTasks(now = new Date()) {
  const at = (days, hours, minutes = 0) => {
    const date = addDays(startOfDay(now), days);
    date.setHours(hours, minutes);
    return date;
  };
  const deadline = (...time) => toLocalDateTime(at(...time));
  const doneAt = (...time) => at(...time).toISOString();
  // Срок в ближайшие сутки, до которого есть время: вечером «сегодня 23:59» уже почти наступило.
  const soon = now.getHours() < 15 ? deadline(0, 23, 59) : deadline(1, 12);
  const { TODO, IN_PROGRESS, DONE } = TASK_STATUS;

  return [
    {
      id: "st-1",
      title: "Кликабельный прототип MVP (ссылка Figma)",
      subject: "Product Start",
      deadline: deadline(-1, 18),
      estimatedHours: 2,
      spentMinutes: 60,
      status: TODO,
      url: "https://mystat.itstep.org/homework",
      notes: "Открыть доступ по ссылке и переотправить на проверку преподавателю.",
    },
    {
      id: "st-2",
      title: "Финальный проект: деплой на Vercel",
      subject: "Vibe Coding",
      deadline: soon,
      estimatedHours: 4,
      spentMinutes: 90,
      status: IN_PROGRESS,
      url: "https://mystat.itstep.org/homework",
      notes: "Репозиторий с историей коммитов, README и рабочая ссылка.",
      steps: steps("st-2", ["Собрать проект без ошибок", "Проверить сайт на телефоне", "Обновить README", "Отправить ссылку"], 2),
    },
    {
      id: "st-3",
      title: "Работа с AI-ассистентом в коде (часть 2)",
      subject: "AI Core",
      deadline: deadline(3, 18),
      estimatedHours: 3,
      status: IN_PROGRESS,
      url: "https://mystat.itstep.org/homework",
      notes: "Статусы, фильтрация и три сквозных сценария.",
    },
    {
      id: "st-4",
      title: "Лабораторная №4: SQL-запросы и индексы",
      subject: "Базы данных",
      deadline: deadline(5, 18),
      estimatedHours: 2.5,
      status: TODO,
      notes: "Сдать файл .sql и скриншоты выполнения запросов в PostgreSQL.",
      repeat: REPEAT.WEEKLY,
      steps: steps("st-4", ["Написать запросы", "Сравнить план с индексом и без", "Сделать скриншоты"]),
    },
    {
      id: "st-6",
      title: "Курсовой проект: схема БД учебного портала",
      subject: "Базы данных",
      deadline: deadline(13, 23, 59),
      estimatedHours: 6,
      status: TODO,
      notes: "Согласовать ER-диаграмму с преподавателем до начала реализации.",
      remind: false,
    },
    {
      id: "st-5",
      title: "Каталог книг на CSS Grid (адаптив)",
      subject: "HTML & CSS",
      deadline: deadline(-2, 18),
      estimatedHours: 2,
      spentMinutes: 150,
      status: DONE,
      completedAt: doneAt(-3, 20),
      grade: 11,
    },
    {
      id: "st-7",
      title: "Сравнение языковых моделей: таблица и вывод",
      subject: "AI Core",
      deadline: deadline(-9, 18),
      estimatedHours: 3,
      spentMinutes: 210,
      status: DONE,
      completedAt: doneAt(-10, 21),
      grade: 12,
    },
    {
      id: "st-8",
      title: "Лабораторная №3: соединения таблиц",
      subject: "Базы данных",
      deadline: deadline(-17, 18),
      estimatedHours: 2,
      spentMinutes: 120,
      status: DONE,
      completedAt: doneAt(-16, 11),
      grade: 9,
    },
  ].map(toStoredTask);
}

const DEMO_TITLES = new Map(createDemoTasks().map((task) => [task.id, task.title]));
const DEMO_SUBJECT_IDS = new Set(createDemoSubjects().map((subject) => subject.id));

/** Пример, который переименовали, уже своё задание. */
export function isDemoTask(task) {
  return DEMO_TITLES.get(task.id) === task.title;
}

export function isDemoSubject(subject) {
  return DEMO_SUBJECT_IDS.has(subject.id);
}
