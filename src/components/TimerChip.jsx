import { useNow } from "../hooks/useNow.js";
import { useTimer } from "../state/timer.jsx";
import { StopIcon } from "./Icons.jsx";

function formatElapsed(ms) {
  const minutes = Math.max(Math.floor(ms / 60_000), 0);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

export function TimerChip() {
  const { task, startedAt, stop } = useTimer();
  const now = useNow(10_000);
  if (!task) return null;
  return (
    <div className="timer-chip">
      <span className="timer-time">{formatElapsed(now - startedAt)}</span>
      <span className="timer-title">{task.title}</span>
      <button
        type="button"
        className="btn-icon"
        aria-label="Остановить таймер и записать время"
        title="Остановить и записать время"
        onClick={stop}
      >
        <StopIcon size={16} />
      </button>
    </div>
  );
}
