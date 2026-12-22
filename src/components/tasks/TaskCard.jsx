import { formatDateTime, formatHours } from "../../domain/dates.js";
import { classifyTaskUrgency, formatDeadlineCountdown, isDone, remainingHours, URGENCY_BUCKETS } from "../../domain/planner.js";
import { REPEAT } from "../../domain/repeat.js";
import { subjectColor } from "../../domain/subjects.js";
import { CheckIcon, RepeatIcon } from "../Icons.jsx";

const PILL_CLASS = {
  [URGENCY_BUCKETS.OVERDUE]: "pill-danger",
  [URGENCY_BUCKETS.TODAY]: "pill-warning",
  [URGENCY_BUCKETS.WEEK]: "pill-info",
  [URGENCY_BUCKETS.LATER]: "pill-neutral",
  [URGENCY_BUCKETS.DONE]: "pill-success",
};

export function DeadlinePill({ task, now }) {
  const bucket = classifyTaskUrgency(task, now);
  const text = isDone(task) ? (task.grade ? `Оценка ${task.grade}` : "Сдано") : formatDeadlineCountdown(task.deadline, now);
  return <span className={`pill ${PILL_CLASS[bucket]}`}>{text}</span>;
}

export function SubjectLabel({ subjects, name }) {
  return (
    <span className="subject-label">
      <span className="dot" style={{ background: subjectColor(subjects, name) }} />
      {name}
    </span>
  );
}

/** Строка списка. Без `onOpen` и `onToggle` её можно только прочитать: так задания видны на главной и по общей ссылке. */
export function TaskCard({ task, subjects, now, onOpen, onToggle }) {
  const done = isDone(task);
  const doneSteps = task.steps.filter((step) => step.done).length;
  const body = (
    <>
      <span className="task-title">{task.title}</span>
      <span className="task-meta">
        <SubjectLabel subjects={subjects} name={task.subject} />
        <span>{formatDateTime(task.deadline)}</span>
        {!done && <span>ещё {formatHours(remainingHours(task))}</span>}
        {task.steps.length > 0 && (
          <span>
            шаги {doneSteps}/{task.steps.length}
          </span>
        )}
        {task.repeat !== REPEAT.NONE && (
          <span className="task-repeat" title="Повторяется">
            <RepeatIcon size={13} />
            <span className="sr-only">Повторяется</span>
          </span>
        )}
      </span>
    </>
  );

  return (
    <li className={`task-card ${done ? "is-done" : ""}`}>
      {onToggle && (
        <button
          type="button"
          className={`check ${done ? "is-checked" : ""}`}
          aria-label={`${done ? "Вернуть в работу" : "Отметить сданным"}: ${task.title}`}
          onClick={() => onToggle(task)}
        >
          {done && <CheckIcon size={14} />}
        </button>
      )}
      {onOpen ? (
        <button type="button" className="task-main" onClick={() => onOpen(task)}>
          {body}
        </button>
      ) : (
        <div className="task-main">{body}</div>
      )}
      <DeadlinePill task={task} now={now} />
    </li>
  );
}
