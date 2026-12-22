import { useState } from "react";
import { findSubject, pickSubjectColor, SUBJECT_COLOR_KEYS, SUBJECT_COLOR_LABELS } from "../domain/subjects.js";
import { findSubjectError, LIMITS } from "../domain/validation.js";
import { Dialog } from "./Dialog.jsx";
import { TextField } from "./Field.jsx";

export function SubjectForm({ subject, subjects, onSave, onClose }) {
  const [form, setForm] = useState(() => subject ?? { name: "", teacher: "", color: pickSubjectColor(subjects) });
  const [error, setError] = useState("");
  const set = (name) => (value) => {
    setForm((previous) => ({ ...previous, [name]: value }));
    setError("");
  };

  function handleSubmit(event) {
    event.preventDefault();
    const same = findSubject(subjects, form.name);
    const problem = same && same.id !== subject?.id ? "Такой предмет уже есть." : findSubjectError({ id: "new", ...form });
    if (problem) setError(problem);
    else onSave(form);
  }

  return (
    <Dialog title={subject ? "Изменить предмет" : "Новый предмет"} onClose={onClose} keepOnBackdrop>
      <form onSubmit={handleSubmit} noValidate>
        <TextField label="Название" value={form.name} onChange={set("name")} error={error} maxLength={LIMITS.subject} data-autofocus="" />
        <TextField
          label="Преподаватель"
          hint="Необязательно"
          value={form.teacher}
          onChange={set("teacher")}
          maxLength={LIMITS.teacher}
        />
        <fieldset className="colors">
          <legend>Цвет</legend>
          {SUBJECT_COLOR_KEYS.map((color) => (
            <label key={color} title={SUBJECT_COLOR_LABELS[color]}>
              <input
                type="radio"
                name="color"
                className="sr-only"
                checked={form.color === color}
                onChange={() => set("color")(color)}
              />
              <span className="color-dot" style={{ background: `var(--subject-${color})` }} />
              <span className="sr-only">{SUBJECT_COLOR_LABELS[color]}</span>
            </label>
          ))}
        </fieldset>
        <div className="dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className="btn btn-primary">
            {subject ? "Сохранить" : "Добавить предмет"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
