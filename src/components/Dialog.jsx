import { useId, useLayoutEffect, useRef } from "react";
import { CloseIcon } from "./Icons.jsx";

/**
 * Окно на нативном <dialog>: браузер сам держит фокус внутри, закрывает по Esc и блокирует страницу под ним.
 * Поле с `data-autofocus` получает фокус сразу: обычный `autoFocus` срабатывает раньше, чем окно открылось.
 * `keepOnBackdrop` включают для форм, чтобы случайный клик мимо не стёр введённое.
 */
export function Dialog({ title, kicker, onClose, keepOnBackdrop = false, children }) {
  const titleId = useId();
  const ref = useRef(null);

  // Layout-эффект закрывает окно, пока оно ещё на странице: тогда браузер возвращает фокус на кнопку, которая его открыла.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    dialog.querySelector("[data-autofocus]")?.focus();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        if (!keepOnBackdrop && event.target === ref.current) onClose();
      }}
    >
      <div className="dialog-body">
        <div className="dialog-head">
          <div>
            {kicker && <div className="dialog-kicker">{kicker}</div>}
            <h2 id={titleId}>{title}</h2>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Закрыть">
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
