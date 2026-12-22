import { useMemo, useState } from "react";
import { EmptyState } from "../components/EmptyState.jsx";
import { EditIcon, PlusIcon, ShareIcon, TrashIcon } from "../components/Icons.jsx";
import { PageHeader } from "../components/PageHeader.jsx";
import { ShareDialog } from "../components/ShareDialog.jsx";
import { formatHours, formatNumber, plural } from "../domain/dates.js";
import { summarizeSubject } from "../domain/stats.js";
import { useNow } from "../hooks/useNow.js";
import { Link, navigate } from "../hooks/useRoute.jsx";
import { useTitle } from "../hooks/useTitle.js";
import { useDialogs } from "../state/dialogs.jsx";
import { usePlanner } from "../state/planner.jsx";
import { useSession } from "../state/session.jsx";
import { useToast } from "../state/toasts.jsx";

function SubjectCard({ subject, onShare }) {
  const { deleteSubject } = usePlanner();
  const { openSubjectForm } = useDialogs();
  const showToast = useToast();
  const { id, name, color, teacher } = subject;

  return (
    <li className="subject-card">
      <div className="subject-head">
        <span className="dot dot-large" style={{ background: `var(--subject-${color})` }} />
        <div>
          <h2>
            <Link href={`/app?subject=${encodeURIComponent(id)}`}>{name}</Link>
          </h2>
          {teacher && <p className="muted small">{teacher}</p>}
        </div>
        {subject.urgent > 0 && <span className="pill pill-danger">Срочных: {subject.urgent}</span>}
      </div>
      <progress className="progress" max={subject.total || 1} value={subject.done} aria-label={`Сдано ${subject.done} из ${subject.total}`} />
      <dl className="facts">
        <div>
          <dt>Сдано</dt>
          <dd>
            {subject.done} из {subject.total}
          </dd>
        </div>
        <div>
          <dt>Осталось</dt>
          <dd>{formatHours(subject.hoursLeft)}</dd>
        </div>
        <div>
          <dt>Средняя оценка</dt>
          <dd>{subject.averageGrade === null ? "нет" : formatNumber(subject.averageGrade)}</dd>
        </div>
      </dl>
      <div className="button-row">
        <button type="button" className="btn btn-secondary btn-small" onClick={() => onShare(subject)}>
          <ShareIcon size={15} />
          Поделиться
        </button>
        <button
          type="button"
          className="btn-icon"
          aria-label={`Изменить предмет ${name}`}
          onClick={() => openSubjectForm({ id, name, color, teacher })}
        >
          <EditIcon size={16} />
        </button>
        <button
          type="button"
          className="btn-icon"
          aria-label={`Удалить предмет ${name}`}
          disabled={subject.total > 0}
          title={subject.total > 0 ? "Сначала удалите или перенесите задания этого предмета" : undefined}
          onClick={() => showToast(`Удалён предмет: ${name}`, { label: "Вернуть", run: deleteSubject(id) })}
        >
          <TrashIcon size={16} />
        </button>
      </div>
    </li>
  );
}

export function SubjectsPage() {
  useTitle("Предметы");
  const { tasks, subjects } = usePlanner();
  const { user } = useSession();
  const { openSubjectForm } = useDialogs();
  const showToast = useToast();
  const now = useNow();
  const [shared, setShared] = useState(null);
  const summaries = useMemo(() => subjects.map((subject) => summarizeSubject(subject, tasks, now)), [subjects, tasks, now]);

  function handleShare(subject) {
    if (user) return setShared(subject);
    return showToast("Поделиться сроками можно с аккаунтом", { label: "Создать", run: () => navigate("/register") });
  }

  return (
    <>
      <PageHeader title="Предметы" text={subjects.length ? plural(subjects.length, "предмет", "предмета", "предметов") : undefined}>
        <button type="button" className="btn btn-primary" onClick={() => openSubjectForm()}>
          <PlusIcon />
          Новый предмет
        </button>
      </PageHeader>
      {summaries.length ? (
        <ul className="subject-grid">
          {summaries.map((subject) => (
            <SubjectCard key={subject.id} subject={subject} onShare={handleShare} />
          ))}
        </ul>
      ) : (
        <EmptyState
          title="Предметов пока нет"
          text="Предмет появится сам, когда вы добавите задание. Здесь будет видно, сколько сдано и сколько осталось по каждому."
        />
      )}
      {shared && <ShareDialog subject={shared} onClose={() => setShared(null)} />}
    </>
  );
}
