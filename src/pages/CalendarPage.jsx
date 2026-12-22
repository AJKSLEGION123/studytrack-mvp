import { useMemo, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "../components/Icons.jsx";
import { PageHeader } from "../components/PageHeader.jsx";
import { TaskCard } from "../components/tasks/TaskCard.jsx";
import { buildMonth, groupByDay, WEEKDAYS } from "../domain/calendar.js";
import { formatDay, formatMonth, plural, toDateKey } from "../domain/dates.js";
import { isDone } from "../domain/planner.js";
import { subjectColor } from "../domain/subjects.js";
import { useNow } from "../hooks/useNow.js";
import { useTaskCommands } from "../hooks/useTaskCommands.js";
import { useTitle } from "../hooks/useTitle.js";
import { useDialogs } from "../state/dialogs.jsx";
import { usePlanner } from "../state/planner.jsx";

const SHOWN_PER_DAY = 3;
const firstOfMonth = (date, shift = 0) => new Date(date.getFullYear(), date.getMonth() + shift, 1);

function DayCell({ day, tasks, isToday, isSelected, onSelect }) {
  const { subjects } = usePlanner();
  const count = tasks.length ? `, ${plural(tasks.length, "задание", "задания", "заданий")}` : "";
  return (
    <button
      type="button"
      className={`day ${day.inMonth ? "" : "is-outside"}`}
      aria-label={`${formatDay(day.date)}${count}`}
      aria-pressed={isSelected}
      aria-current={isToday ? "date" : undefined}
      onClick={() => onSelect(day)}
    >
      <span className="day-number">{day.date.getDate()}</span>
      {tasks.slice(0, SHOWN_PER_DAY).map((task) => (
        <span key={task.id} className={`day-task ${isDone(task) ? "is-struck" : ""}`}>
          <span className="dot" style={{ background: subjectColor(subjects, task.subject) }} />
          <span className="day-title">{task.title}</span>
        </span>
      ))}
      {tasks.length > SHOWN_PER_DAY && <span className="day-more">ещё {tasks.length - SHOWN_PER_DAY}</span>}
    </button>
  );
}

export function CalendarPage() {
  useTitle("Календарь");
  const { tasks, subjects } = usePlanner();
  const { openTask, openTaskForm } = useDialogs();
  const { toggleDone } = useTaskCommands();
  const now = useNow();
  const today = toDateKey(now);
  const [month, setMonth] = useState(() => firstOfMonth(now));
  const [selected, setSelected] = useState({ key: today, date: now });
  const byDay = useMemo(() => groupByDay(tasks), [tasks]);
  const weeks = useMemo(() => buildMonth(month), [month]);
  const selectedTasks = byDay[selected.key] ?? [];

  function select(day) {
    setSelected(day);
    setMonth(firstOfMonth(day.date));
  }

  return (
    <>
      <PageHeader title="Календарь">
        <div className="month-nav">
          <button type="button" className="btn-icon" aria-label="Предыдущий месяц" onClick={() => setMonth(firstOfMonth(month, -1))}>
            <ChevronLeftIcon />
          </button>
          <strong aria-live="polite">{formatMonth(month)}</strong>
          <button type="button" className="btn-icon" aria-label="Следующий месяц" onClick={() => setMonth(firstOfMonth(month, 1))}>
            <ChevronRightIcon />
          </button>
          <button type="button" className="btn btn-secondary btn-small" onClick={() => select({ key: today, date: now })}>
            Сегодня
          </button>
        </div>
      </PageHeader>

      <div className="calendar">
        <div className="weekdays" aria-hidden="true">
          {WEEKDAYS.map((name) => (
            <span key={name}>{name}</span>
          ))}
        </div>
        <div className="month">
          {weeks.flat().map((day) => (
            <DayCell
              key={day.key}
              day={day}
              tasks={byDay[day.key] ?? []}
              isToday={day.key === today}
              isSelected={day.key === selected.key}
              onSelect={select}
            />
          ))}
        </div>
      </div>

      <section className="group">
        <div className="group-head">
          <h2>{formatDay(selected.date)}</h2>
          <button type="button" className="btn btn-secondary btn-small" onClick={() => openTaskForm({ deadline: `${selected.key}T23:59` })}>
            <PlusIcon size={16} />
            Добавить на этот день
          </button>
        </div>
        {selectedTasks.length ? (
          <ul className="task-list">
            {selectedTasks.map((task) => (
              <TaskCard key={task.id} task={task} subjects={subjects} now={now} onOpen={openTask} onToggle={toggleDone} />
            ))}
          </ul>
        ) : (
          <p className="muted">В этот день сдавать ничего не нужно.</p>
        )}
      </section>
    </>
  );
}
