import { useEffect, useState } from "react";
import { api } from "../api/client.js";
import { EmptyState } from "../components/EmptyState.jsx";
import { PublicLayout } from "../components/PublicLayout.jsx";
import { TaskCard } from "../components/tasks/TaskCard.jsx";
import { plural } from "../domain/dates.js";
import { TASK_STATUS } from "../domain/planner.js";
import { toStoredTask } from "../domain/validation.js";
import { useNow } from "../hooks/useNow.js";
import { Link, navigate } from "../hooks/useRoute.jsx";
import { useTitle } from "../hooks/useTitle.js";
import { usePlanner } from "../state/planner.jsx";
import { readGuestData } from "../state/plannerStore.js";
import { useSession } from "../state/session.jsx";
import { useToast } from "../state/toasts.jsx";
import { createId } from "../utils/createId.js";

function SharedTasks({ share }) {
  const { importData, clearDemo, tasks: ownTasks } = usePlanner();
  const { user } = useSession();
  const showToast = useToast();
  const now = useNow();
  const { author, subject, color } = share;
  const subjects = [{ id: "shared", name: subject, color, teacher: "" }];
  const tasks = share.tasks.map((task) => toStoredTask({ ...task, subject, status: TASK_STATUS.TODO }));
  const isKnown = (task) => ownTasks.some((own) => own.title === task.title && own.deadline === task.deadline);
  const fresh = tasks.filter((task) => !isKnown(task));

  function handleAdd() {
    // Новичку нужны сроки одногруппника, а не вперемешку с примерами.
    if (!user && readGuestData() === null) clearDemo();
    importData({ tasks: fresh.map((task) => ({ ...task, id: createId() })), subjects });
    showToast(`Добавлено: ${plural(fresh.length, "задание", "задания", "заданий")}`);
    navigate("/app");
  }

  return (
    <div className="narrow">
      <h1>{subject}</h1>
      <p className="muted">
        Сроками делится {author}. Впереди {plural(tasks.length, "задание", "задания", "заданий")}.
      </p>
      {tasks.length > 0 && (
        <ul className="task-list">
          {tasks.map((task) => (
            <TaskCard key={task.id} task={task} subjects={subjects} now={now} />
          ))}
        </ul>
      )}
      {tasks.length > 0 && fresh.length === 0 && <p className="shared-known">Все эти задания у вас уже есть.</p>}
      <div className="button-row">
        {fresh.length > 0 ? (
          <button type="button" className="btn btn-primary btn-large" onClick={handleAdd}>
            Добавить себе ({fresh.length})
          </button>
        ) : (
          <Link href="/app" className="btn btn-primary btn-large">
            Открыть мои дедлайны
          </Link>
        )}
      </div>
    </div>
  );
}

export function SharePage({ token }) {
  const [state, setState] = useState({ status: "loading" });
  useTitle(state.share ? state.share.subject : "Общие сроки");

  useEffect(() => {
    let isCurrent = true;
    api.get(`/shares/${encodeURIComponent(token)}`).then(
      (share) => isCurrent && setState({ status: "ready", share }),
      (error) => isCurrent && setState({ status: "error", message: error.message })
    );
    return () => {
      isCurrent = false;
    };
  }, [token]);

  return (
    <PublicLayout>
      {state.status === "loading" && <p className="narrow muted">Загружаю сроки…</p>}
      {state.status === "error" && (
        <div className="narrow">
          <EmptyState title="Не получилось открыть ссылку" text={state.message}>
            <Link href="/about" className="btn btn-primary">
              Что такое StudyTrack
            </Link>
          </EmptyState>
        </div>
      )}
      {state.status === "ready" && <SharedTasks share={state.share} />}
    </PublicLayout>
  );
}
