import { useState } from "react";
import { TextField } from "../components/Field.jsx";
import { BellIcon, BookIcon, CalendarIcon, ChartIcon, PlanIcon, ShareIcon } from "../components/Icons.jsx";
import { PublicLayout } from "../components/PublicLayout.jsx";
import { TaskCard } from "../components/tasks/TaskCard.jsx";
import { createDemoSubjects, createDemoTasks } from "../data/demoTasks.js";
import { addDays, formatDateTime, toDateKey } from "../domain/dates.js";
import { BUFFER_HOURS, formatDeadlineCountdown, isDone, latestStart, TASK_STATUS } from "../domain/planner.js";
import { useNow } from "../hooks/useNow.js";
import { Link } from "../hooks/useRoute.jsx";
import { useTitle } from "../hooks/useTitle.js";
import { parseDecimal } from "../utils/number.js";

const FEATURES = [
  { Icon: PlanIcon, title: "План по дням", text: "Раскладывает часы работы до сроков. Если времени не хватает, скажет заранее и покажет, сколько часов не помещается." },
  { Icon: BellIcon, title: "Напоминания", text: "Уведомление приходит за сутки и ещё раз в тот момент, когда пора садиться за работу." },
  { Icon: CalendarIcon, title: "Календарь", text: "Месяц на одном экране. Подписка добавляет сроки в Google Календарь и на iPhone." },
  { Icon: ShareIcon, title: "Ссылка для группы", text: "Один человек вносит сроки предмета, остальные забирают их к себе по ссылке." },
  { Icon: BookIcon, title: "Шаги, время, оценки", text: "Большую работу можно разбить на шаги, включить таймер и записать оценку." },
  { Icon: ChartIcon, title: "Статистика", text: "Сколько сдано вовремя и насколько ваши оценки времени расходятся с фактом." },
];

const QUESTIONS = [
  { title: "Это бесплатно?", text: "Да. Платных функций и рекламы нет." },
  { title: "Можно без регистрации?", text: "Да. Тогда задания хранятся только в вашем браузере. Когда создадите аккаунт, их можно перенести одним нажатием." },
  { title: "Работает без интернета?", text: "Да. Сайт открывается и сохраняет правки на устройстве, а когда сеть появится, отправит их сам." },
  { title: "Чем это лучше календаря?", text: "Календарь знает только дату. StudyTrack учитывает, сколько часов займёт работа, поэтому большое задание поднимется наверх раньше маленького с тем же сроком." },
];

/** Работающий пример главной идеи: срок минус часы работы минус запас. */
function StartCalculator() {
  const now = useNow();
  const [deadline, setDeadline] = useState(() => `${toDateKey(addDays(new Date(), 1))}T18:00`);
  const [hours, setHours] = useState("4");
  const task = { deadline, estimatedHours: parseDecimal(hours), spentMinutes: 0, status: TASK_STATUS.TODO, grade: null };
  const isReady = !Number.isNaN(new Date(deadline).getTime()) && task.estimatedHours > 0 && task.estimatedHours <= 100;
  const start = isReady ? latestStart(task) : null;

  return (
    <section className="calculator" aria-label="Когда садиться за работу">
      <h2>Когда пора садиться?</h2>
      <div className="form-grid">
        <TextField label="Сдать до" type="datetime-local" value={deadline} onChange={setDeadline} />
        <TextField label="Работы, часов" inputMode="decimal" autoComplete="off" value={hours} onChange={setHours} />
      </div>
      <output className="calculator-result">
        {isReady ? (
          <>
            <span className="muted">{start > now ? "Начать не позже" : "Начинать нужно было"}</span>
            <strong>{formatDateTime(start)}</strong>
            <span className="muted small">Срок {formatDeadlineCountdown(deadline, now)}</span>
          </>
        ) : (
          <span className="muted">Укажите срок и количество часов.</span>
        )}
      </output>
      <p className="muted small">Срок минус часы работы минус {BUFFER_HOURS} часа запаса на правки и отправку.</p>
    </section>
  );
}

function Preview() {
  const now = useNow();
  const [demo] = useState(() => ({ tasks: createDemoTasks(), subjects: createDemoSubjects() }));
  const tasks = demo.tasks.filter((task) => !isDone(task)).slice(0, 4);
  return (
    <section className="landing-section landing-split">
      <div>
        <h2>Порядок считается сам</h2>
        <p>
          Обычный список сортирует задания по дате. StudyTrack смотрит ещё и на объём работы: если до срока 10 часов, а делать 4, задание
          уже срочное.
        </p>
        <p>Цвет показывает, сколько осталось: красный значит «начинать сейчас», жёлтый «сдать за сутки», синий «ближайшие 7 дней».</p>
      </div>
      <ul className="task-list" aria-label="Пример списка">
        {tasks.map((task) => (
          <TaskCard key={task.id} task={task} subjects={demo.subjects} now={now} />
        ))}
      </ul>
    </section>
  );
}

export function LandingPage() {
  useTitle("");
  return (
    <PublicLayout>
      <section className="hero">
        <div>
          <h1>Открыл и видишь, что сдавать первым</h1>
          <p className="hero-text">
            StudyTrack собирает учебные дедлайны и считает, когда пора садиться за каждую работу. Не за день до срока, а с учётом того,
            сколько часов она займёт.
          </p>
          <div className="button-row">
            <Link href="/register" className="btn btn-primary btn-large">
              Создать аккаунт
            </Link>
            <Link href="/app" className="btn btn-secondary btn-large">
              Открыть демо
            </Link>
          </div>
          <p className="muted small">Демо открывается сразу, без регистрации.</p>
        </div>
        <StartCalculator />
      </section>

      <Preview />

      <section className="landing-section">
        <h2>Что ещё умеет</h2>
        <ul className="features">
          {FEATURES.map(({ Icon, title, text }) => (
            <li key={title}>
              <Icon size={22} />
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="landing-section">
        <h2>Вопросы</h2>
        <div className="questions">
          {QUESTIONS.map(({ title, text }) => (
            <details key={title}>
              <summary>{title}</summary>
              <p>{text}</p>
            </details>
          ))}
        </div>
      </section>
    </PublicLayout>
  );
}
