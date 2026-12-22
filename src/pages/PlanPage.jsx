import { useMemo } from "react";
import { EmptyState } from "../components/EmptyState.jsx";
import { FormError } from "../components/Field.jsx";
import { HoursStepper } from "../components/HoursStepper.jsx";
import { PageHeader } from "../components/PageHeader.jsx";
import { SubjectLabel } from "../components/tasks/TaskCard.jsx";
import { addDays, formatDateTime, formatDay, formatHours, toDateKey } from "../domain/dates.js";
import { isDone } from "../domain/planner.js";
import { buildStudyPlan } from "../domain/schedule.js";
import { subjectColor } from "../domain/subjects.js";
import { useAsyncAction } from "../hooks/useAsyncAction.js";
import { useNow } from "../hooks/useNow.js";
import { useTitle } from "../hooks/useTitle.js";
import { useDialogs } from "../state/dialogs.jsx";
import { usePlanner } from "../state/planner.jsx";

function dayTitle({ key, date }, now) {
  if (key === toDateKey(now)) return `Сегодня, ${formatDay(date)}`;
  return key === toDateKey(addDays(now, 1)) ? `Завтра, ${formatDay(date)}` : formatDay(date);
}

function Day({ day, now }) {
  const { subjects } = usePlanner();
  const { openTask } = useDialogs();
  return (
    <li className="plan-day">
      <div className="plan-head">
        <h2>{dayTitle(day, now)}</h2>
        <span className="muted">
          {formatHours(day.used)} из {formatHours(day.capacity)}
        </span>
      </div>
      <ul className="plan-blocks">
        {day.blocks.map(({ task, hours }) => (
          <li key={task.id}>
            <button type="button" className="plan-block" onClick={() => openTask(task)}>
              <span className="plan-track">
                <span style={{ background: subjectColor(subjects, task.subject), width: `${(hours / day.capacity) * 100}%` }} />
              </span>
              <span className="plan-text">
                <strong>{task.title}</strong>
                <span className="muted small">
                  <SubjectLabel subjects={subjects} name={task.subject} />, срок {formatDateTime(task.deadline)}
                </span>
              </span>
              <span className="plan-hours">{formatHours(hours)}</span>
            </button>
          </li>
        ))}
      </ul>
    </li>
  );
}

export function PlanPage() {
  useTitle("План");
  const { tasks, settings, setDailyHours } = usePlanner();
  const { openTaskForm } = useDialogs();
  const now = useNow();
  const { dailyHours } = settings;
  const plan = useMemo(() => buildStudyPlan(tasks, { now, dailyHours }), [tasks, now, dailyHours]);
  const changeHours = useAsyncAction(setDailyHours);
  const days = plan.days.filter((day) => day.blocks.length);

  return (
    <>
      <PageHeader title="План по дням" text="Сначала долги и ближайшие сроки. План пересчитывается после каждой правки.">
        <div className="labelled">
          <span>Учусь в день</span>
          <HoursStepper
            label="Сколько часов в день вы готовы учиться"
            value={dailyHours}
            onChange={changeHours.run}
            disabled={changeHours.isBusy}
          />
        </div>
      </PageHeader>
      <FormError>{changeHours.error}</FormError>

      {plan.shortages.length > 0 && (
        <section className="notice notice-danger" aria-label="Не хватает времени">
          <strong>Не хватает времени до срока</strong>
          <ul>
            {plan.shortages.map(({ task, hours }) => (
              <li key={task.id}>
                {task.title}: не помещается {formatHours(hours)}
              </li>
            ))}
          </ul>
          <p>Добавьте часов в день, уменьшите объём работы или заранее договоритесь о переносе.</p>
        </section>
      )}

      {days.length ? (
        <>
          <p className="muted">
            Осталось {formatHours(plan.totalHours)} работы. План составлен на две недели, занятия с 8:00 до 23:00.
          </p>
          <ol className="plan">
            {days.map((day) => (
              <Day key={day.key} day={day} now={now} />
            ))}
          </ol>
        </>
      ) : (
        <EmptyState
          title={tasks.some((task) => !isDone(task)) ? "На ближайшие две недели дел нет" : "Планировать нечего"}
          text="Когда появится задание со сроком, здесь будет видно, в какой день и сколько над ним работать."
        >
          <button type="button" className="btn btn-primary" onClick={() => openTaskForm()}>
            Добавить задание
          </button>
        </EmptyState>
      )}
    </>
  );
}
