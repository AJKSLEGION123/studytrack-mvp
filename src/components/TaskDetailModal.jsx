import { useState } from "react";
import {
  BUCKET_META,
  classifyTaskUrgency,
  formatDateRu,
  formatDeadlineCountdown,
  STATUS_LABELS,
  TASK_STATUS,
} from "../domain/planner.js";
import { Modal } from "./Modal.jsx";

export function TaskDetailModal({ task, onEdit, onDelete, onStatusChange, onClose }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const bucket = classifyTaskUrgency(task);

  return (
    <Modal
      title={task.title}
      kicker={`${task.subject} · ${BUCKET_META[bucket].title}`}
      onClose={onClose}
    >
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

      <div className="modal-actions modal-actions-split">
        <div className="modal-actions-group">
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
    </Modal>
  );
}
