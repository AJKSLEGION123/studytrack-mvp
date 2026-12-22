import { useMemo, useState } from "react";
import { EmptyState } from "../components/EmptyState.jsx";
import { PageHeader } from "../components/PageHeader.jsx";
import { SubjectLabel } from "../components/tasks/TaskCard.jsx";
import { addDays, formatHours, formatNumber, formatShortDate, plural } from "../domain/dates.js";
import { buildStatistics } from "../domain/stats.js";
import { useNow } from "../hooks/useNow.js";
import { useTitle } from "../hooks/useTitle.js";
import { usePlanner } from "../state/planner.jsx";

const NONE = "—";

function describeEstimates(ratio) {
  if (ratio === null) return "Записывайте время, и здесь появится сравнение с планом.";
  if (ratio > 1.15) return "Работа идёт дольше, чем вы планируете. Закладывайте больше часов.";
  if (ratio < 0.85) return "Вы управляетесь быстрее, чем планируете.";
  return "Вы точно оцениваете, сколько займёт работа.";
}

function Tile({ label, value, note }) {
  return (
    <div className="tile">
      <span className="tile-label">{label}</span>
      <strong>{value}</strong>
      <span className="muted small">{note}</span>
    </div>
  );
}

/** Столбцы по неделям. Точные числа видны при наведении и лежат в таблице для программ чтения с экрана. */
function WeeksChart({ weeks }) {
  const [activeKey, setActiveKey] = useState(null);
  const max = Math.max(...weeks.map((week) => week.count), 1);
  const shown = weeks.find((week) => week.key === activeKey) ?? weeks.at(-1);
  const range = (week) => `${formatShortDate(week.start)} – ${formatShortDate(addDays(week.start, 6))}`;

  return (
    <figure className="chart">
      <figcaption>
        <h2>Сдано по неделям</h2>
        <p className="muted">
          {range(shown)}: {plural(shown.count, "задание", "задания", "заданий")}
        </p>
      </figcaption>
      <div className="bars" aria-hidden="true" onPointerLeave={() => setActiveKey(null)}>
        {weeks.map((week) => (
          <div
            key={week.key}
            className={`bar-slot ${shown.key === week.key ? "is-active" : ""}`}
            onPointerEnter={() => setActiveKey(week.key)}
          >
            <div className="bar-track">
              <div className="bar" style={{ height: `${(week.count / max) * 100}%` }} />
            </div>
            <span>{formatShortDate(week.start)}</span>
          </div>
        ))}
      </div>
      <table className="sr-only">
        <caption>Сдано заданий по неделям</caption>
        <tbody>
          {weeks.map((week) => (
            <tr key={week.key}>
              <th scope="row">{range(week)}</th>
              <td>{week.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function SubjectsTable({ rows, subjects }) {
  return (
    <section className="chart">
      <h2 id="subjects-table">По предметам</h2>
      <div className="table-wrap" role="region" aria-labelledby="subjects-table" tabIndex={0}>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Предмет</th>
              <th scope="col">Сдано</th>
              <th scope="col">Осталось</th>
              <th scope="col">Потрачено</th>
              <th scope="col">Оценка</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <th scope="row">
                  <SubjectLabel subjects={subjects} name={row.name} />
                </th>
                <td>
                  {row.done} из {row.total}
                </td>
                <td>{formatHours(row.hoursLeft)}</td>
                <td>{formatHours(row.hoursSpent)}</td>
                <td>{row.averageGrade === null ? NONE : formatNumber(row.averageGrade)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function StatsPage() {
  useTitle("Статистика");
  const { tasks, subjects } = usePlanner();
  const now = useNow();
  const stats = useMemo(() => buildStatistics(tasks, subjects, now), [tasks, subjects, now]);

  if (!stats.done) {
    return (
      <>
        <PageHeader title="Статистика" />
        <EmptyState
          title="Считать пока нечего"
          text="Отметьте первое задание сданным. Здесь появятся сроки, оценки и то, насколько точно вы планируете время."
        />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Статистика" />
      <div className="tiles">
        <Tile
          label="Сдано вовремя"
          value={stats.onTimeRate === null ? NONE : `${Math.round(stats.onTimeRate * 100)}%`}
          note={`${stats.onTime} из ${stats.dated}`}
        />
        <Tile
          label="Средняя оценка"
          value={stats.averageGrade === null ? NONE : formatNumber(stats.averageGrade)}
          note="По 12-балльной шкале"
        />
        <Tile label="Потрачено времени" value={formatHours(stats.hoursSpent)} note="По таймеру и записям" />
        <Tile
          label="Факт к плану"
          value={stats.estimateRatio === null ? NONE : `×${formatNumber(stats.estimateRatio)}`}
          note={describeEstimates(stats.estimateRatio)}
        />
      </div>
      <WeeksChart weeks={stats.weeks} />
      <SubjectsTable rows={stats.subjects} subjects={subjects} />
    </>
  );
}
