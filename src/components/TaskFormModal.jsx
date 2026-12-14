import { useState } from "react";
import { validateTaskInput } from "../domain/validation.js";
import { SUBJECT_COLORS } from "../data/demoTasks.js";
import { Modal } from "./Modal.jsx";

const KNOWN_SUBJECTS = Object.keys(SUBJECT_COLORS);

export function TaskFormModal({ initialTask, onSave, onClose }) {
  const [form, setForm] = useState({
    title: initialTask?.title || "",
    subject: initialTask?.subject || KNOWN_SUBJECTS[0],
    deadline: initialTask?.deadline || "",
    estimatedHours: initialTask?.estimatedHours ?? 2,
    url: initialTask?.url || "",
    notes: initialTask?.notes || "",
    remindInTg: initialTask?.remindInTg ?? true,
  });
  const [errors, setErrors] = useState({});

  function updateField(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
  }

  function handleSubmit(e) {
    e.preventDefault();
    const res = validateTaskInput(form);
    if (!res.isValid) {
      setErrors(res.errors);
      return;
    }
    onSave(form);
  }

  return (
    <Modal title={initialTask ? "Редактировать задание" : "Новое учебное задание"} onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        <div className="form-group">
          <label htmlFor="f-title">Название задания *</label>
          <input
            id="f-title"
            className={errors.title ? "err" : ""}
            placeholder="Например: Практическая работа №2"
            value={form.title}
            onChange={(e) => updateField("title", e.target.value)}
          />
          {errors.title && <div className="err-text">{errors.title}</div>}
        </div>

        <div className="form-group">
          <label htmlFor="f-subject">Предмет *</label>
          <input
            id="f-subject"
            list="subjects-list"
            className={errors.subject ? "err" : ""}
            value={form.subject}
            onChange={(e) => updateField("subject", e.target.value)}
          />
          <datalist id="subjects-list">
            {KNOWN_SUBJECTS.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          {errors.subject && <div className="err-text">{errors.subject}</div>}
        </div>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor="f-deadline">Дедлайн *</label>
            <input
              id="f-deadline"
              type="datetime-local"
              className={errors.deadline ? "err" : ""}
              value={form.deadline}
              onChange={(e) => updateField("deadline", e.target.value)}
            />
            {errors.deadline && <div className="err-text">{errors.deadline}</div>}
          </div>

          <div className="form-group">
            <label htmlFor="f-hours">Часы (~) *</label>
            <input
              id="f-hours"
              type="number"
              step="0.5"
              min="0.5"
              max="100"
              className={errors.estimatedHours ? "err" : ""}
              value={form.estimatedHours}
              onChange={(e) => updateField("estimatedHours", e.target.value)}
            />
            {errors.estimatedHours && <div className="err-text">{errors.estimatedHours}</div>}
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="f-url">Ссылка на задание / MyStat</label>
          <input
            id="f-url"
            type="url"
            className={errors.url ? "err" : ""}
            placeholder="https://mystat.itstep.org/homework"
            value={form.url}
            onChange={(e) => updateField("url", e.target.value)}
          />
          {errors.url && <div className="err-text">{errors.url}</div>}
        </div>

        <div className="form-group">
          <label htmlFor="f-notes">Заметка по сдаче</label>
          <textarea
            id="f-notes"
            rows={3}
            className={errors.notes ? "err" : ""}
            placeholder="Формат файлов, требования преподавателя..."
            value={form.notes}
            onChange={(e) => updateField("notes", e.target.value)}
          />
          {errors.notes && <div className="err-text">{errors.notes}</div>}
        </div>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={form.remindInTg}
            onChange={(e) => updateField("remindInTg", e.target.checked)}
          />
          Напомнить в Telegram перед дедлайном
        </label>

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className="btn btn-primary">
            {initialTask ? "Сохранить изменения" : "Создать задание"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
