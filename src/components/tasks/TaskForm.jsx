import { useState } from "react";
import { addDays, formatDateTime, formatHours, toDateKey } from "../../domain/dates.js";
import { isDone, latestStart } from "../../domain/planner.js";
import { REPEAT_LABELS } from "../../domain/repeat.js";
import { LIMITS, validateTaskInput } from "../../domain/validation.js";
import { createId } from "../../utils/createId.js";
import { parseDecimal, toDecimalText } from "../../utils/number.js";
import { Dialog } from "../Dialog.jsx";
import { Field, TextField } from "../Field.jsx";
import { CloseIcon, PlusIcon } from "../Icons.jsx";

const EMPTY_FORM = {
  title: "",
  subject: "",
  deadline: "",
  estimatedHours: "2",
  spentHours: "0",
  url: "",
  notes: "",
  remind: true,
  repeat: "NONE",
  steps: [],
  grade: "",
};

function toForm(task) {
  return {
    ...EMPTY_FORM,
    ...task,
    estimatedHours: toDecimalText(task.estimatedHours ?? EMPTY_FORM.estimatedHours),
    spentHours: toDecimalText(Math.round((task.spentMinutes ?? 0) / 6) / 10),
    grade: String(task.grade ?? ""),
  };
}

function toPayload({ spentHours, ...form }) {
  return { ...form, estimatedHours: parseDecimal(form.estimatedHours), spentMinutes: parseDecimal(spentHours || "0") * 60 };
}

/** Только то, что правили в форме: остальное за это время могло измениться в другой вкладке или на телефоне. */
function toPatch(form, initial) {
  const isChanged = ([field]) => {
    const name = field === "spentMinutes" ? "spentHours" : field;
    return JSON.stringify(form[name]) !== JSON.stringify(initial[name]);
  };
  return Object.fromEntries(Object.entries(toPayload(form)).filter(isChanged));
}

function addStep(steps, draft) {
  const title = draft.trim();
  return title ? [...steps, { id: createId(), title, done: false }] : steps;
}

const QUICK_DEADLINES = [
  { label: "Сегодня", days: 0 },
  { label: "Завтра", days: 1 },
  { label: "Через неделю", days: 7 },
];

function StartHint({ form }) {
  const payload = toPayload(form);
  const { errors } = validateTaskInput(payload);
  if (errors.deadline || errors.estimatedHours) return null;
  const start = latestStart({ ...payload, status: "TODO" });
  return (
    <p className="start-hint">
      {start > new Date() ? `Начать не позже: ${formatDateTime(start)}. ` : "Начинать нужно прямо сейчас. "}
      Это {formatHours(payload.estimatedHours)} работы и 2 ч запаса.
    </p>
  );
}

function StepsEditor({ steps, draft, error, onChange, onDraftChange }) {
  function add() {
    onChange(addStep(steps, draft));
    onDraftChange("");
  }

  return (
    <Field label="Шаги" error={error} hint="Разбейте большую работу на части. Enter добавляет шаг.">
      {(field) => (
        <>
          {steps.length > 0 && (
            <ul className="steps-editor">
              {steps.map((step) => (
                <li key={step.id}>
                  <span>{step.title}</span>
                  <button
                    type="button"
                    className="btn-icon"
                    aria-label={`Убрать шаг: ${step.title}`}
                    onClick={() => onChange(steps.filter((item) => item.id !== step.id))}
                  >
                    <CloseIcon size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="input-row">
            <input
              {...field}
              value={draft}
              maxLength={LIMITS.stepTitle}
              placeholder="Например: сделать скриншоты"
              onChange={(event) => onDraftChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  add();
                }
              }}
            />
            <button type="button" className="btn btn-secondary" onClick={add} aria-label="Добавить шаг">
              <PlusIcon size={16} />
            </button>
          </div>
        </>
      )}
    </Field>
  );
}

/** `task` с id — правка, без id — новое задание с заполненными полями (например, день из календаря). */
export function TaskForm({ task, subjects, onSave, onClose }) {
  const isEditing = Boolean(task?.id);
  const [initial] = useState(() => toForm(task ?? {}));
  const [form, setForm] = useState(initial);
  const [stepDraft, setStepDraft] = useState("");
  const [errors, setErrors] = useState({});
  const hasExtra = Boolean(form.url || form.notes || form.steps.length || form.repeat !== "NONE" || form.spentHours !== "0");
  const [isExtraOpen, setIsExtraOpen] = useState(isEditing && hasExtra);

  const set = (name) => (value) => {
    setForm((previous) => ({ ...previous, [name]: value }));
    setErrors((previous) => ({ ...previous, [name]: undefined }));
  };

  function handleSubmit(event) {
    event.preventDefault();
    // Шаг, который вписали, но не подтвердили клавишей Enter, тоже сохраняется.
    const complete = { ...form, steps: addStep(form.steps, stepDraft) };
    const result = validateTaskInput(toPayload(complete));
    if (result.isValid) return onSave(isEditing ? toPatch(complete, initial) : toPayload(complete));
    setForm(complete);
    setStepDraft("");
    setErrors(result.errors);
    if (["url", "notes", "steps", "repeat", "spentMinutes", "grade"].some((name) => result.errors[name])) setIsExtraOpen(true);
    const formElement = event.currentTarget;
    return requestAnimationFrame(() => formElement.querySelector("[aria-invalid]")?.focus());
  }

  return (
    <Dialog title={isEditing ? "Изменить задание" : "Новое задание"} onClose={onClose} keepOnBackdrop>
      <form onSubmit={handleSubmit} noValidate>
        <TextField
          label="Что сдать"
          placeholder="Лабораторная №4: SQL-запросы"
          value={form.title}
          onChange={set("title")}
          error={errors.title}
          maxLength={LIMITS.title}
          data-autofocus={isEditing ? undefined : ""}
        />
        <TextField
          label="Предмет"
          placeholder="Базы данных"
          list="subject-options"
          value={form.subject}
          onChange={set("subject")}
          error={errors.subject}
          hint="Нового предмета ещё нет в списке? Просто впишите название."
          maxLength={LIMITS.subject}
          autoComplete="off"
        />
        <datalist id="subject-options">
          {subjects.map((subject) => (
            <option key={subject.id} value={subject.name} />
          ))}
        </datalist>

        <div className="form-grid">
          <TextField
            label="Дедлайн"
            type="datetime-local"
            min="2024-01-01T00:00"
            max="2035-12-31T23:59"
            value={form.deadline}
            onChange={set("deadline")}
            error={errors.deadline}
          />
          <TextField
            label="Сколько часов займёт"
            inputMode="decimal"
            autoComplete="off"
            value={form.estimatedHours}
            onChange={set("estimatedHours")}
            error={errors.estimatedHours}
          />
        </div>
        <div className="quick-row">
          {QUICK_DEADLINES.map(({ label, days }) => (
            <button
              key={label}
              type="button"
              className="chip"
              onClick={() => set("deadline")(`${toDateKey(addDays(new Date(), days))}T23:59`)}
            >
              {label}, 23:59
            </button>
          ))}
        </div>
        <StartHint form={form} />

        <details className="extra" open={isExtraOpen} onToggle={(event) => setIsExtraOpen(event.currentTarget.open)}>
          <summary>Ссылка, заметка, шаги и повтор</summary>
          <TextField
            label="Ссылка на задание"
            type="url"
            placeholder="https://mystat.itstep.org/homework"
            value={form.url}
            onChange={set("url")}
            error={errors.url}
          />
          <Field label="Заметка" error={errors.notes}>
            {(field) => (
              <textarea
                {...field}
                rows={3}
                placeholder="Формат файлов, требования преподавателя"
                value={form.notes}
                onChange={(event) => set("notes")(event.target.value)}
              />
            )}
          </Field>
          <StepsEditor steps={form.steps} draft={stepDraft} error={errors.steps} onChange={set("steps")} onDraftChange={setStepDraft} />
          <div className="form-grid">
            <Field label="Повтор" hint="Следующее появится, когда сдадите это." error={errors.repeat}>
              {(field) => (
                <select {...field} value={form.repeat} onChange={(event) => set("repeat")(event.target.value)}>
                  {Object.entries(REPEAT_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <TextField
              label="Уже потрачено, часов"
              inputMode="decimal"
              autoComplete="off"
              value={form.spentHours}
              onChange={set("spentHours")}
              error={errors.spentMinutes}
            />
          </div>
        </details>

        {isEditing && isDone(task) && (
          <TextField
            label="Оценка (от 1 до 12)"
            type="number"
            min="1"
            max="12"
            value={form.grade}
            onChange={set("grade")}
            error={errors.grade}
          />
        )}

        <label className="checkbox">
          <input type="checkbox" checked={form.remind} onChange={(event) => set("remind")(event.target.checked)} />
          Напомнить о сроке
        </label>

        <div className="dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className="btn btn-primary">
            {isEditing ? "Сохранить" : "Добавить задание"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
