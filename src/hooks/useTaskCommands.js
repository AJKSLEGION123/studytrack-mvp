import { formatDay } from "../domain/dates.js";
import { isDone, TASK_STATUS } from "../domain/planner.js";
import { usePlanner } from "../state/planner.jsx";
import { useToast } from "../state/toasts.jsx";

/** Действия с заданием, у которых есть сообщение и отмена. Общие для списка, календаря и карточки. */
export function useTaskCommands() {
  const { setStatus, deleteTask } = usePlanner();
  const showToast = useToast();

  return {
    toggleDone(task) {
      if (isDone(task)) return setStatus(task.id, TASK_STATUS.TODO);
      const { next, undo } = setStatus(task.id, TASK_STATUS.DONE);
      const text = next ? `Сдано. Следующее задание серии: ${formatDay(next.deadline)}.` : `Сдано: ${task.title}`;
      return showToast(text, { label: "Отменить", run: undo });
    },
    remove(task) {
      showToast(`Удалено: ${task.title}`, { label: "Вернуть", run: deleteTask(task.id) });
    },
  };
}
