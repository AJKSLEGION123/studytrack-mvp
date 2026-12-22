import { createContext, useCallback, useContext, useRef, useState } from "react";
import { CloseIcon } from "../components/Icons.jsx";

const VISIBLE_MS = 7000;
const MAX_TOASTS = 3;
const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);

  const close = useCallback((id) => setToasts((list) => list.filter((toast) => toast.id !== id)), []);

  /** action: `{ label, run }`, обычно отмена. */
  const showToast = useCallback(
    (text, action) => {
      const id = (nextId.current += 1);
      setToasts((list) => [...list, { id, text, action }].slice(-MAX_TOASTS));
      setTimeout(() => close(id), VISIBLE_MS);
    },
    [close]
  );

  return (
    <ToastContext value={showToast}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map(({ id, text, action }) => (
          <div key={id} className="toast">
            <span>{text}</span>
            {action && (
              <button
                type="button"
                className="toast-action"
                onClick={() => {
                  action.run();
                  close(id);
                }}
              >
                {action.label}
              </button>
            )}
            <button type="button" className="toast-close" aria-label="Закрыть сообщение" onClick={() => close(id)}>
              <CloseIcon size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  );
}

export const useToast = () => useContext(ToastContext);
