import { formatDateTime, formatHours } from "../../domain/dates.js";
import { isDone, latestStart, STATUS_LABELS, TASK_STATUS } from "../../domain/planner.js";
import { REPEAT, REPEAT_LABELS } from "../../domain/repeat.js";
import { useTaskCommands } from "../../hooks/useTaskCommands.js";
import { usePlanner } from "../../state/planner.jsx";
import { useTimer } from "../../state/timer.jsx";
import { Dialog } from "../Dialog.jsx";
import { EditIcon, PlayIcon, StopIcon, TrashIcon } from "../Icons.jsx";
import { DeadlinePill, SubjectLabel } from "./TaskCard.jsx";

const GRADES = Array.from({ length: 12 }, (_, index) => 12 - index);

function Steps({ task, onToggle }) {
  if (!task.steps.length) return null;
  return (
    <section className="detail-section">
      <h3>Шаги</h3>
      <ul className="steps">
        {task.steps.map((step) => (
          <li key={step.id}>
            <label className="checkbox">
              <input type="checkbox" checked={step.done} onChange={() => onToggle(task.id, step.id)} />
              <span className={step.done ? "is-struck" : ""}>{step.title}</span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TimeLog({ task, now }) {
  const { logTime } = usePlanner();
  const timer = useTimer();
  const isRunning = timer.task?.id === task.id;
  const spent = task.spentMinutes / 60;
  const start = latestStart(task);
  return (
    <section className="detail-section">
      <h3>Время</h3>
      <p>
        Потрачено {formatHours(spent)} из {formatHours(task.estimatedHours)}.{" "}
        {start > now ? `Начать не позже: ${formatDateTime(start)}.` : "По расчёту начинать уже пора."}
      </p>
      <progress className="progress" max={task.estimatedHours} value={Math.min(spent, task.estimatedHours)} aria-label="Потраченное время" />
      <div className="button-row">
        <button type="button" className={`btn ${isRunning ? "btn-danger" : "btn-secondary"}`} onClick={() => (isRunning ? timer.stop() : timer.start(task.id))}>
          {isRunning ? <StopIcon size={15} /> : <PlayIcon size={15} />}
          {isRunning ? "Остановить таймер" : "Запустить таймер"}
        </button>
        {[30, 60].map((minutes) => (
          <button key={minutes} type="button" className="btn btn-secondary" onClick={() => logTime(task.id, minutes)}>
            +{minutes === 60 ? "1 ч" : `${minutes} мин`}
          </button>
        ))}
      </div>
    </section>
  );
}

export function TaskDialog({ task, now, onEdit, onClose }) {
  const { subjects, toggleStep, setStatus, updateTask } = usePlanner();
  const { toggleDone, remove } = useTaskCommands();
  const done = isDone(task);

  /** Карточка закрывается, иначе сообщение с кнопкой «Отменить» осталось бы под ней. */
  function finish() {
    toggleDone(task);
    onClose();
  }

  return (
    <Dialog title={task.title} kicker={<SubjectLabel subjects={subjects} name={task.subject} />} onClose={onClose}>
      <div className="detail-top">
        <span>{formatDateTime(task.deadline)}</span>
        <DeadlinePill task={task} now={now} />
        {!done && (
          <select
            aria-label="Статус"
            value={task.status}
            onChange={(event) =>
              event.target.value === TASK_STATUS.DONE ? finish() : setStatus(task.id, event.target.value)
            }
          >
            {Object.entries(STATUS_LABELS).map(([status, label]) => (
              <option key={status} value={status}>
                {label}
              </option>
            ))}
          </select>
        )}
        {done && (
          <label className="inline-field">
            Оценка
            <select
              value={task.grade ?? ""}
              onChange={(event) => updateTask(task.id, { grade: event.target.value ? Number(event.target.value) : null })}
            >
              <option value="">нет</option>
              {GRADES.map((grade) => (
                <option key={grade} value={grade}>
                  {grade}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {task.url && (
        <p>
          <a href={task.url} target="_blank" rel="noreferrer" className="break">
            {task.url}
          </a>
        </p>
      )}
      {task.notes && <p className="detail-notes">{task.notes}</p>}
      <Steps task={task} onToggle={toggleStep} />
      {!done && <TimeLog task={task} now={now} />}
      <p className="muted small">
        {task.remind ? "Напоминание включено." : "Напоминание выключено."}
        {task.repeat !== REPEAT.NONE && ` Повтор: ${REPEAT_LABELS[task.repeat].toLowerCase()}.`}
        {done && task.completedAt && ` Сдано ${formatDateTime(task.completedAt)}.`}
      </p>

      <div className="dialog-actions">
        <button
          type="button"
          className="btn btn-ghost-danger push-left"
          onClick={() => {
            onClose();
            remove(task);
          }}
        >
          <TrashIcon size={16} />
          Удалить
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => onEdit(task)}>
          <EditIcon size={16} />
          Изменить
        </button>
        <button type="button" className="btn btn-primary" onClick={finish}>
          {done ? "Вернуть в работу" : "Отметить сданным"}
        </button>
      </div>
    </Dialog>
  );
}
