import { useState } from "react";
import {
  BUCKET_META,
  classifyTaskUrgency,
  formatDateRu,
  formatDeadlineCountdown,
  STATUS_LABELS,
  TASK_STATUS,
} from "../domain/planner.js";
import { CloseIcon } from "./Icons.jsx";

export function TaskDetailModal({ task, onEdit, onDelete, onStatusChange, onClose }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const bucket = classifyTaskUrgency(task);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--blue)", marginBottom: 4 }}>
              {task.subject} · {BUCKET_META[bucket].title}
            </div>
            <h2>{task.title}</h2>
          </div>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Закрыть">
            <CloseIcon />
          </button>
        </div>

        <div style={{ display: "grid", gap: 10, fontSize: 14, marginBottom: 18 }}>
          <div>
            <strong>Дедлайн:</strong> {formatDateRu(task.deadline)} ({formatDeadlineCountdown(task.deadline)})
          </div>
          <div>
            <strong>Оценка времени:</strong> ~{task.estimatedHours} ч
          </div>
          <div>
            <strong>Статус:</strong> {STATUS_LABELS[task.status]}
          </div>
          <div>
            <strong>Telegram-напоминание:</strong> {task.remindInTg ? "Включено" : "Выключено"}
          </div>
          {task.url && (
            <div>
              <strong>Ссылка:</strong>{" "}
              <a href={task.url} target="_blank" rel="noreferrer">
                {task.url}
              </a>
            </div>
          )}
          {task.notes && (
            <div style={{ background: "var(--bg)", padding: 12, borderRadius: 10 }}>
              <strong>Заметка:</strong>
              <div style={{ marginTop: 4 }}>{task.notes}</div>
            </div>
          )}
        </div>

        <div className="modal-actions" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                onStatusChange(
                  task.id,
                  task.status === TASK_STATUS.DONE ? TASK_STATUS.TODO : TASK_STATUS.DONE
                );
                onClose();
              }}
            >
              {task.status === TASK_STATUS.DONE ? "Вернуть в работу" : "Отметить сданным"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => onEdit(task)}>
              Редактировать
            </button>
          </div>

          {!confirmDelete ? (
            <button type="button" className="btn btn-danger" onClick={() => setConfirmDelete(true)}>
              Удалить
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                onDelete(task.id);
                onClose();
              }}
            >
              Подтвердить удаление
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
