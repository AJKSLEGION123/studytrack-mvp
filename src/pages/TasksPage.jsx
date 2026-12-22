import { useMemo, useState } from "react";
import { EmptyState } from "../components/EmptyState.jsx";
import { PlayIcon, PlusIcon, SearchIcon, StopIcon } from "../components/Icons.jsx";
import { PageHeader } from "../components/PageHeader.jsx";
import { SubjectLabel, TaskCard } from "../components/tasks/TaskCard.jsx";
import { formatDateTime, formatHours, plural } from "../domain/dates.js";
import {
  BUCKET_TITLES,
  computeStats,
  filterAndGroupTasks,
  formatDeadlineCountdown,
  latestStart,
  remainingHours,
  STATUS_LABELS,
  URGENCY_BUCKETS,
} from "../domain/planner.js";
import { pickNextTask } from "../domain/schedule.js";
import { useNow } from "../hooks/useNow.js";
import { Link, navigate, useRoute } from "../hooks/useRoute.jsx";
import { useTaskCommands } from "../hooks/useTaskCommands.js";
import { useTitle } from "../hooks/useTitle.js";
import { useDialogs } from "../state/dialogs.jsx";
import { usePlanner } from "../state/planner.jsx";
import { useTimer } from "../state/timer.jsx";

const { OVERDUE, TODAY, WEEK, LATER, DONE } = URGENCY_BUCKETS;
const BUCKET_ORDER = [OVERDUE, TODAY, WEEK, LATER, DONE];
const DONE_SHOWN = 5;
const NO_FILTERS = { status: "ALL", urgency: "ALL", query: "" };

/** Главный ответ приложения: за что браться прямо сейчас. */
function NextTask({ task, now }) {
  const { subjects } = usePlanner();
  const { openTask } = useDialogs();
  const { toggleDone } = useTaskCommands();
  const timer = useTimer();
  const start = latestStart(task);
  const isLate = start <= now;
  const isRunning = timer.task?.id === task.id;

  return (
    <section className={`next-task ${isLate ? "is-late" : ""}`} aria-label="С чего начать">
      <div>
        <p className="next-kicker">{isLate ? "Начните с этого прямо сейчас" : "Начните с этого"}</p>
        <h2>{task.title}</h2>
        <p className="next-meta">
          <SubjectLabel subjects={subjects} name={task.subject} />
          <span>Срок: {formatDeadlineCountdown(task.deadline, now)}</span>
          <span>Осталось работы: {formatHours(remainingHours(task))}</span>
          {!isLate && <span>Сесть не позже: {formatDateTime(start)}</span>}
        </p>
      </div>
      <div className="next-actions">
        <button type="button" className="btn btn-primary" onClick={() => (isRunning ? timer.stop() : timer.start(task.id))}>
          {isRunning ? <StopIcon size={15} /> : <PlayIcon size={15} />}
          {isRunning ? "Остановить таймер" : "Начать работу"}
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => toggleDone(task)}>
          Сдано
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => openTask(task)}>
          Подробнее
        </button>
      </div>
    </section>
  );
}

function StatFilters({ stats, active, onSelect }) {
  const cards = [
    { key: OVERDUE, value: stats.overdue, tone: "danger" },
    { key: TODAY, value: stats.today, tone: "warning" },
    { key: WEEK, value: stats.week, tone: "info" },
    { key: DONE, value: stats.done, tone: "success" },
  ];
  return (
    <div className="stat-row">
      {cards.map(({ key, value, tone }) => (
        <button
          key={key}
          type="button"
          className={`stat stat-${tone}`}
          aria-pressed={active === key}
          onClick={() => onSelect(active === key ? "ALL" : key)}
        >
          <strong>{value}</strong>
          <span>{BUCKET_TITLES[key]}</span>
        </button>
      ))}
    </div>
  );
}

function SubjectChips({ subjects, selected, onSelect }) {
  if (subjects.length < 2) return null;
  return (
    <div className="chips" role="group" aria-label="Предмет">
      <button type="button" className="chip" aria-pressed={!selected} onClick={() => onSelect(null)}>
        Все предметы
      </button>
      {subjects.map(({ id, name, color }) => (
        <button
          key={id}
          type="button"
          className="chip"
          aria-pressed={selected?.id === id}
          onClick={() => onSelect(selected?.id === id ? null : id)}
        >
          <span className="dot" style={{ background: `var(--subject-${color})` }} />
          {name}
        </button>
      ))}
    </div>
  );
}

function Group({ bucket, tasks, now }) {
  const { subjects } = usePlanner();
  const { openTask } = useDialogs();
  const { toggleDone } = useTaskCommands();
  const [isExpanded, setIsExpanded] = useState(false);
  if (!tasks.length) return null;
  const isShortened = bucket === DONE && tasks.length > DONE_SHOWN && !isExpanded;
  const shown = isShortened ? tasks.slice(0, DONE_SHOWN) : tasks;

  return (
    <section className="group">
      <h2 className={bucket === OVERDUE ? "is-danger" : ""}>
        {BUCKET_TITLES[bucket]} <span>{tasks.length}</span>
      </h2>
      <ul className="task-list">
        {shown.map((task) => (
          <TaskCard key={task.id} task={task} subjects={subjects} now={now} onOpen={openTask} onToggle={toggleDone} />
        ))}
      </ul>
      {isShortened && (
        <button type="button" className="btn-link" onClick={() => setIsExpanded(true)}>
          Показать ещё {tasks.length - DONE_SHOWN}
        </button>
      )}
    </section>
  );
}

function FirstTask() {
  const { loadDemo } = usePlanner();
  const { openTaskForm } = useDialogs();
  return (
    <EmptyState
      title="Заданий пока нет"
      text="Добавьте первое: название, предмет, срок и сколько часов займёт. Остальное StudyTrack посчитает сам."
    >
      <button type="button" className="btn btn-primary" onClick={() => openTaskForm()}>
        <PlusIcon />
        Добавить первое задание
      </button>
      <Link href="/app/settings#data" className="btn btn-secondary">
        Загрузить из таблицы
      </Link>
      <button type="button" className="btn btn-secondary" onClick={loadDemo}>
        Показать примеры
      </button>
    </EmptyState>
  );
}

export function TasksPage() {
  useTitle("Дедлайны");
  const { tasks, subjects, settings } = usePlanner();
  const { openTaskForm } = useDialogs();
  const { params } = useRoute();
  const now = useNow();
  const [filters, setFilters] = useState(NO_FILTERS);
  const subject = subjects.find((item) => item.id === params.get("subject"));

  const stats = useMemo(() => computeStats(tasks, now), [tasks, now]);
  const next = useMemo(() => pickNextTask(tasks, { now, dailyHours: settings.dailyHours }), [tasks, now, settings.dailyHours]);
  const groups = useMemo(
    () => filterAndGroupTasks(tasks, { ...filters, subject: subject?.name ?? "ALL" }, now),
    [tasks, filters, subject, now]
  );
  const isFiltered = Boolean(subject) || Object.keys(NO_FILTERS).some((key) => filters[key] !== NO_FILTERS[key]);
  const hasResults = BUCKET_ORDER.some((bucket) => groups[bucket].length);
  const active = stats.total - stats.done;
  const summary = active
    ? `Впереди ${plural(active, "задание", "задания", "заданий")}, в работе ${stats.inProgress}`
    : "Всё сдано, можно отдыхать";

  const set = (name, value) => setFilters((previous) => ({ ...previous, [name]: value }));
  const selectSubject = (id) => navigate(id ? `/app?subject=${encodeURIComponent(id)}` : "/app", { replace: true });
  function resetFilters() {
    setFilters(NO_FILTERS);
    selectSubject(null);
  }

  return (
    <>
      <PageHeader title="Мои дедлайны" text={tasks.length ? summary : undefined}>
        <button
          type="button"
          className="btn btn-primary"
          title="Клавиша N"
          onClick={() => openTaskForm(subject && { subject: subject.name })}
        >
          <PlusIcon />
          Добавить задание
        </button>
      </PageHeader>

      {!tasks.length ? (
        <FirstTask />
      ) : (
        <>
          {next && !isFiltered && <NextTask task={next} now={now} />}
          <StatFilters stats={stats} active={filters.urgency} onSelect={(value) => set("urgency", value)} />
          <div className="toolbar">
            <div className="search">
              <SearchIcon />
              <input
                id="task-search"
                type="search"
                aria-label="Поиск по заданиям"
                placeholder="Найти задание"
                value={filters.query}
                onChange={(event) => set("query", event.target.value)}
              />
            </div>
            <select aria-label="Статус" value={filters.status} onChange={(event) => set("status", event.target.value)}>
              <option value="ALL">Все статусы</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <SubjectChips subjects={subjects} selected={subject} onSelect={selectSubject} />

          {hasResults ? (
            BUCKET_ORDER.map((bucket) => <Group key={bucket} bucket={bucket} tasks={groups[bucket]} now={now} />)
          ) : (
            <EmptyState
              title={filters.query ? `Ничего не нашлось по запросу «${filters.query}»` : "С такими фильтрами заданий нет"}
              text="Измените запрос или сбросьте фильтры."
            >
              <button type="button" className="btn btn-secondary" onClick={resetFilters}>
                Сбросить фильтры
              </button>
            </EmptyState>
          )}
        </>
      )}
    </>
  );
}
