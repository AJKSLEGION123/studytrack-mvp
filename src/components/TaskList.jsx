import {
  BUCKET_META,
  formatDateRu,
  formatDeadlineCountdown,
  STATUS_LABELS,
  TASK_STATUS,
  URGENCY_BUCKETS,
} from "../domain/planner.js";
import { SUBJECT_COLORS } from "../data/demoTasks.js";
import { CheckIcon } from "./Icons.jsx";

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

export function TaskList({ groups, onToggleDone, onStatusChange, onOpenDetail, onResetFilters }) {
  const totalShown = BUCKET_ORDER.reduce((acc, k) => acc + groups[k].length, 0);

  if (totalShown === 0) {
    return (
      <div className="empty-box">
        <div style={{ fontWeight: 600, fontSize: 16, marginBottom: 6, color: "var(--text)" }}>
          По выбранным фильтрам задач нет
        </div>
        <div style={{ marginBottom: 14 }}>
          Попробуйте сбросить фильтры или добавьте новое учебное задание.
        </div>
        <button type="button" className="btn btn-secondary" onClick={onResetFilters}>
          Сбросить фильтры
        </button>
      </div>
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
              const subjColor = SUBJECT_COLORS[task.subject] || "#5F6773";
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

                  <div className="task-main" onClick={() => onOpenDetail(task)}>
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
                    <option value={TASK_STATUS.TODO}>{STATUS_LABELS[TASK_STATUS.TODO]}</option>
                    <option value={TASK_STATUS.IN_PROGRESS}>{STATUS_LABELS[TASK_STATUS.IN_PROGRESS]}</option>
                    <option value={TASK_STATUS.DONE}>{STATUS_LABELS[TASK_STATUS.DONE]}</option>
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
