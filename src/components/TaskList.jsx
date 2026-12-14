import {
  BUCKET_META,
  formatDateRu,
  formatDeadlineCountdown,
  TASK_STATUS,
  URGENCY_BUCKETS,
} from "../domain/planner.js";
import { getSubjectColor } from "../data/demoTasks.js";
import { CheckIcon } from "./Icons.jsx";
import { StatusOptions } from "./StatusOptions.jsx";
import { onActivateKey } from "../utils/keyboard.js";

const BUCKET_ORDER = [
  URGENCY_BUCKETS.OVERDUE,
  URGENCY_BUCKETS.TODAY,
  URGENCY_BUCKETS.WEEK,
  URGENCY_BUCKETS.LATER,
  URGENCY_BUCKETS.DONE,
];

function badgeClass(bucket) {
  if (bucket === URGENCY_BUCKETS.OVERDUE) return "pill-overdue";
  if (bucket === URGENCY_BUCKETS.TODAY) return "pill-today";
  if (bucket === URGENCY_BUCKETS.DONE) return "pill-done";
  return "pill-week";
}

function EmptyState({ title, text, actionLabel, actionClass, onAction }) {
  return (
    <div className="empty-box">
      <div className="empty-title">{title}</div>
      <div className="empty-text">{text}</div>
      <button type="button" className={`btn ${actionClass}`} onClick={onAction}>
        {actionLabel}
      </button>
    </div>
  );
}

export function TaskList({
  groups,
  hasTasks,
  onToggleDone,
  onStatusChange,
  onOpenDetail,
  onResetFilters,
  onCreate,
}) {
  const totalShown = BUCKET_ORDER.reduce((acc, k) => acc + groups[k].length, 0);

  if (!hasTasks) {
    return (
      <EmptyState
        title="Задач пока нет"
        text="Добавьте первое учебное задание, и StudyTrack сам рассчитает его срочность."
        actionLabel="Добавить задание"
        actionClass="btn-primary"
        onAction={onCreate}
      />
    );
  }

  if (totalShown === 0) {
    return (
      <EmptyState
        title="По выбранным фильтрам задач нет"
        text="Попробуйте сбросить фильтры или добавьте новое учебное задание."
        actionLabel="Сбросить фильтры"
        actionClass="btn-secondary"
        onAction={onResetFilters}
      />
    );
  }

  return (
    <div>
      {BUCKET_ORDER.map((bucket) => {
        const items = groups[bucket];
        if (!items.length) return null;
        const meta = BUCKET_META[bucket];
        const isUrgent = bucket === URGENCY_BUCKETS.OVERDUE;

        return (
          <section key={bucket} className="group-block">
            <h2 className={`group-title ${isUrgent ? "urgent" : ""}`}>
              {meta.title} · {items.length}
            </h2>

            {items.map((task) => {
              const isDone = task.status === TASK_STATUS.DONE;
              const subjColor = getSubjectColor(task.subject);
              return (
                <div
                  key={task.id}
                  className={`task-card ${isUrgent ? "urgent" : ""} ${isDone ? "done-card" : ""}`}
                >
                  <button
                    type="button"
                    aria-label={isDone ? "Вернуть в работу" : "Отметить сданным"}
                    className={`check-btn ${isDone ? "checked" : ""}`}
                    onClick={() => onToggleDone(task.id)}
                  >
                    {isDone && <CheckIcon size={14} />}
                  </button>

                  <div
                    className="task-main"
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenDetail(task)}
                    onKeyDown={onActivateKey(() => onOpenDetail(task))}
                  >
                    <div className="task-name">{task.title}</div>
                    <div className="task-meta">
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <span className="dot" style={{ background: subjColor }} />
                        {task.subject}
                      </span>
                      <span>{formatDateRu(task.deadline)}</span>
                      <span>~{task.estimatedHours} ч</span>
                    </div>
                  </div>

                  <select
                    aria-label={`Статус для ${task.title}`}
                    className="status-select"
                    value={task.status}
                    onChange={(e) => onStatusChange(task.id, e.target.value)}
                  >
                    <StatusOptions />
                  </select>

                  <span className={`pill ${badgeClass(task.bucket)}`}>
                    {isDone ? "Сдано" : formatDeadlineCountdown(task.deadline)}
                  </span>
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
