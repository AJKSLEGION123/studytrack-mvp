import { plural } from "../domain/dates.js";
import { usePlanner } from "../state/planner.jsx";
import { SYNC } from "../state/plannerStore.js";

function describe({ status, pending }) {
  switch (status) {
    case SYNC.LOCAL:
      return { tone: "neutral", text: "Без аккаунта" };
    case SYNC.LOADING:
      return { tone: "neutral", text: "Загружаю…" };
    case SYNC.SAVING:
      return { tone: "neutral", text: "Сохраняю…" };
    case SYNC.OFFLINE:
      return {
        tone: "warning",
        text: pending ? `Нет сети, ждёт отправки: ${plural(pending, "изменение", "изменения", "изменений")}` : "Нет сети",
      };
    case SYNC.FAILED:
      return { tone: "warning", text: "Сервер не отвечает, повторю сам" };
    case SYNC.REJECTED:
      return { tone: "danger", text: "Не сохранено" };
    case SYNC.SIGNED_OUT:
      return { tone: "danger", text: "Нужно войти снова" };
    default:
      return { tone: "success", text: "Сохранено" };
  }
}

export function SyncStatus() {
  const { sync } = usePlanner();
  const { tone, text } = describe(sync);
  return (
    <span className={`sync sync-${tone}`} role="status">
      <span className="dot" />
      {text}
    </span>
  );
}
