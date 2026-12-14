import { classifyTaskUrgency, TASK_STATUS, URGENCY_BUCKETS } from "../domain/planner.js";
import { getSubjectColor } from "../data/demoTasks.js";
import { onActivateKey } from "../utils/keyboard.js";

export function SubjectsView({ tasks, now, onSelectSubject }) {
  const bySubject = {};
  for (const t of tasks) {
    if (!bySubject[t.subject]) {
      bySubject[t.subject] = { total: 0, done: 0, urgent: 0, hoursLeft: 0 };
    }
    const row = bySubject[t.subject];
    row.total += 1;
    if (t.status === TASK_STATUS.DONE) {
      row.done += 1;
    } else {
      row.hoursLeft += Number(t.estimatedHours) || 0;
      const b = classifyTaskUrgency(t, now);
      if (b === URGENCY_BUCKETS.OVERDUE || b === URGENCY_BUCKETS.TODAY) {
        row.urgent += 1;
      }
    }
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 14 }}>
      {Object.entries(bySubject).map(([subject, info]) => {
        const color = getSubjectColor(subject);
        const progress = Math.round((info.done / info.total) * 100);
        return (
          <div
            key={subject}
            className="task-card"
            style={{ flexDirection: "column", alignItems: "stretch", cursor: "pointer" }}
            role="button"
            tabIndex={0}
            onClick={() => onSelectSubject(subject)}
            onKeyDown={onActivateKey(() => onSelectSubject(subject))}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
                <span className="dot" style={{ background: color }} />
                {subject}
              </span>
              <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
                {info.done}/{info.total} сдано
              </span>
            </div>

            <div style={{ height: 8, background: "var(--bg)", borderRadius: 99, overflow: "hidden" }}>
              <div style={{ width: `${progress}%`, height: "100%", background: color }} />
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--text-muted)" }}>
              <span>Осталось: ~{info.hoursLeft.toFixed(1)} ч</span>
              {info.urgent > 0 && (
                <span style={{ color: "var(--terra-text)", fontWeight: 600 }}>Срочных: {info.urgent}</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
