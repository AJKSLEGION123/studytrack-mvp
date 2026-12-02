import { URGENCY_BUCKETS } from "../domain/planner.js";

export function StatsStrip({ stats, activeUrgency, onSelectUrgency }) {
  const cards = [
    { key: URGENCY_BUCKETS.OVERDUE, val: stats.overdue, label: "Просрочено / Критично", cls: "urgent" },
    { key: URGENCY_BUCKETS.TODAY, val: stats.today, label: "Сегодня", cls: "today" },
    { key: URGENCY_BUCKETS.WEEK, val: stats.week, label: "На этой неделе", cls: "" },
    { key: URGENCY_BUCKETS.DONE, val: stats.done, label: "Сдано", cls: "done" },
  ];

  return (
    <div className="stats-grid">
      {cards.map((c) => {
        const isActive = activeUrgency === c.key;
        return (
          <button
            type="button"
            key={c.key}
            className={`stat-card ${c.cls} ${isActive ? "active" : ""}`}
            onClick={() => onSelectUrgency(isActive ? "ALL" : c.key)}
            title="Нажмите, чтобы отфильтровать"
          >
            <span className="stat-val">{c.val}</span>
            <span className="stat-lbl">{c.label}</span>
          </button>
        );
      })}
    </div>
  );
}
