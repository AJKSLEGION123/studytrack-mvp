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
    <div className="subjects-grid">
      {Object.entries(bySubject).map(([subject, info]) => {
        const color = getSubjectColor(subject);
        const progress = Math.round((info.done / info.total) * 100);
        return (
          <div
            key={subject}
            className="task-card subject-card"
            role="button"
            tabIndex={0}
            onClick={() => onSelectSubject(subject)}
            onKeyDown={onActivateKey(() => onSelectSubject(subject))}
          >
            <div className="subject-head">
              <span className="subject-name">
                <span className="dot" style={{ background: color }} />
                {subject}
              </span>
              <span className="subject-count">
                {info.done}/{info.total} сдано
              </span>
            </div>

            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${progress}%`, background: color }} />
            </div>

            <div className="subject-foot">
              <span>Осталось: ~{info.hoursLeft.toFixed(1)} ч</span>
              {info.urgent > 0 && (
                <span className="subject-urgent">Срочных: {info.urgent}</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
