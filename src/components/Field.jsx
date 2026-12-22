import { useId, useState } from "react";
import { EyeIcon, EyeOffIcon } from "./Icons.jsx";

/** Подпись, поле, подсказка и ошибка, связанные для программ чтения с экрана. `children` получает атрибуты поля. */
export function Field({ label, hint, error, children }) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error || hint;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": note ? noteId : undefined })}
      {note && (
        <div id={noteId} className={error ? "field-error" : "field-hint"}>
          {note}
        </div>
      )}
    </div>
  );
}

export function TextField({ label, hint, error, value, onChange, ...props }) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(field) => <input {...field} {...props} value={value} onChange={(event) => onChange(event.target.value)} />}
    </Field>
  );
}

export function PasswordField({ label, hint, error, value, onChange, ...props }) {
  const [isVisible, setIsVisible] = useState(false);
  return (
    <Field label={label} hint={hint} error={error}>
      {(field) => (
        <div className="password-box">
          <input
            {...field}
            {...props}
            type={isVisible ? "text" : "password"}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
          <button
            type="button"
            className="btn-icon"
            aria-label={isVisible ? "Скрыть пароль" : "Показать пароль"}
            aria-pressed={isVisible}
            onClick={() => setIsVisible(!isVisible)}
          >
            {isVisible ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        </div>
      )}
    </Field>
  );
}

export function FormError({ children }) {
  return children ? (
    <div className="notice notice-danger" role="alert">
      {children}
    </div>
  ) : null;
}
