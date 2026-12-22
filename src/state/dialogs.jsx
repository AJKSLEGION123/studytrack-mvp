import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Dialog } from "../components/Dialog.jsx";
import { SubjectForm } from "../components/SubjectForm.jsx";
import { TaskDialog } from "../components/tasks/TaskDialog.jsx";
import { TaskForm } from "../components/tasks/TaskForm.jsx";
import { useNow } from "../hooks/useNow.js";
import { navigate, useRoute } from "../hooks/useRoute.jsx";
import { usePlanner } from "./planner.jsx";
import { useSession } from "./session.jsx";
import { useToast } from "./toasts.jsx";

const DialogsContext = createContext(null);

function ConfirmDialog({ title, text, confirmLabel, cancelLabel = "Отмена", onResult }) {
  return (
    <Dialog title={title} onClose={() => onResult(false)}>
      <p>{text}</p>
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={() => onResult(false)}>
          {cancelLabel}
        </button>
        <button type="button" className="btn btn-danger" onClick={() => onResult(true)}>
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}

/** Окна, которые открываются с любого экрана. Карточка задания живёт в адресе (?task=id): на неё ведут уведомления. */
export function DialogsProvider({ children }) {
  const { tasks, subjects, createTask, updateTask, saveSubject, synchronize } = usePlanner();
  const { user } = useSession();
  const showToast = useToast();
  const { params } = useRoute();
  const now = useNow();
  const [dialog, setDialog] = useState(null);
  const taskId = params.get("task");
  const openedTask = tasks.find((task) => task.id === taskId);
  const isMissing = Boolean(taskId) && !openedTask;
  const closingId = useRef(null);

  const close = useCallback(() => setDialog(null), []);
  const value = useMemo(
    () => ({
      openTask(task) {
        const url = new URL(location.href);
        url.searchParams.set("task", task.id);
        navigate(url.href, { state: { isTaskCard: true } });
      },
      openTaskForm: (task) => setDialog({ kind: "task", task }),
      openSubjectForm: (subject) => setDialog({ kind: "subject", subject }),
      /** Спрашивает подтверждение. Возвращает Promise<boolean>. */
      confirm: (options) =>
        new Promise((resolve) => {
          setDialog({
            kind: "confirm",
            options,
            onResult(result) {
              setDialog(null);
              resolve(result);
            },
          });
        }),
    }),
    []
  );

  /** Возврат назад не оставляет в истории лишних записей. По ссылке из уведомления возвращаться некуда. */
  function closeTask() {
    if (closingId.current === taskId) return;
    closingId.current = taskId;
    if (history.state?.isTaskCard) {
      history.back();
      return;
    }
    const url = new URL(location.href);
    url.searchParams.delete("task");
    navigate(url.href, { replace: true });
  }

  useEffect(() => {
    closingId.current = null;
  }, [taskId]);

  // Ссылка ведёт на задание, которого здесь нет: возможно, его добавили на другом устройстве, поэтому сначала спрашиваем сервер.
  useEffect(() => {
    if (!isMissing || closingId.current === taskId) return undefined;
    let isCurrent = true;
    Promise.resolve(user && synchronize({ refresh: true })).then(() => {
      if (!isCurrent) return;
      showToast("Не нашли это задание. Возможно, его удалили.");
      closeTask();
    });
    return () => {
      isCurrent = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- проверяем один раз для каждого адреса
  }, [isMissing, taskId]);

  function handleSaveTask(payload) {
    const { id } = dialog.task ?? {};
    if (!id) {
      createTask(payload);
      showToast(`Добавлено: ${payload.title}`);
    } else if (updateTask(id, payload)) {
      showToast("Изменения сохранены");
    } else {
      showToast("Это задание уже удалили, сохранять некуда.");
    }
    close();
  }

  return (
    <DialogsContext value={value}>
      {children}
      {openedTask && !dialog && (
        <TaskDialog
          key={openedTask.id}
          task={openedTask}
          now={now}
          onEdit={(task) => setDialog({ kind: "task", task })}
          onClose={closeTask}
        />
      )}
      {dialog?.kind === "task" && (
        <TaskForm
          task={tasks.find((task) => task.id === dialog.task?.id) ?? dialog.task}
          subjects={subjects}
          onSave={handleSaveTask}
          onClose={close}
        />
      )}
      {dialog?.kind === "subject" && (
        <SubjectForm
          subject={dialog.subject}
          subjects={subjects}
          onSave={(subject) => {
            saveSubject(subject);
            close();
          }}
          onClose={close}
        />
      )}
      {dialog?.kind === "confirm" && <ConfirmDialog {...dialog.options} onResult={dialog.onResult} />}
    </DialogsContext>
  );
}

export const useDialogs = () => useContext(DialogsContext);
