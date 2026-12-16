import { useMemo, useState } from "react";
import { computeStats, filterAndGroupTasks } from "./domain/planner.js";
import { getSubjectColor } from "./data/demoTasks.js";
import { useTasks } from "./hooks/useTasks.js";
import { useNow } from "./hooks/useNow.js";
import { PlusIcon, SearchIcon } from "./components/Icons.jsx";
import { Sidebar } from "./components/Sidebar.jsx";
import { StatsStrip } from "./components/StatsStrip.jsx";
import { TaskList } from "./components/TaskList.jsx";
import { TaskFormModal } from "./components/TaskFormModal.jsx";
import { TaskDetailModal } from "./components/TaskDetailModal.jsx";
import { TelegramModal } from "./components/TelegramModal.jsx";
import { SyncModal } from "./components/SyncModal.jsx";
import { SyncStatus } from "./components/SyncStatus.jsx";
import { SubjectsView } from "./components/SubjectsView.jsx";
import { StatusOptions } from "./components/StatusOptions.jsx";

export function App() {
  const {
    tasks,
    telegram,
    setTelegram,
    syncCode,
    switchCode,
    sync,
    addTask,
    updateTask,
    setStatus,
    toggleDone,
    deleteTask,
    resetDemo,
  } = useTasks();

  const [view, setView] = useState("tasks");
  const [subjectFilter, setSubjectFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [urgencyFilter, setUrgencyFilter] = useState("ALL");
  const [query, setQuery] = useState("");

  const [editingTask, setEditingTask] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [detailTask, setDetailTask] = useState(null);
  const [showTg, setShowTg] = useState(false);
  const [showSync, setShowSync] = useState(false);

  const now = useNow();
  const stats = useMemo(() => computeStats(tasks, now), [tasks, now]);
  const urgentCount = stats.overdue + stats.today;
  const subjects = useMemo(() => [...new Set(tasks.map((t) => t.subject))], [tasks]);
  const activeSubject = subjects.includes(subjectFilter) ? subjectFilter : "ALL";

  const groups = useMemo(
    () =>
      filterAndGroupTasks(tasks, {
        subject: activeSubject,
        status: statusFilter,
        urgency: urgencyFilter,
        query,
      }, now),
    [tasks, activeSubject, statusFilter, urgencyFilter, query, now]
  );

  function resetFilters() {
    setSubjectFilter("ALL");
    setStatusFilter("ALL");
    setUrgencyFilter("ALL");
    setQuery("");
  }

  function handleResetDemo() {
    if (!window.confirm("Заменить все задачи демо-набором? Ваши задачи будут удалены.")) return;
    resetDemo();
    resetFilters();
  }

  return (
    <div className="app-shell">
      <Sidebar
        activeView={view}
        onNavigate={setView}
        urgentCount={urgentCount}
        telegram={telegram}
        onOpenTelegram={() => setShowTg(true)}
      />

      <main className="main-area">
        <div className="container">
          <header className="page-header">
            <div>
              <h1>{view === "tasks" ? "Мои дедлайны" : "Сводка по предметам"}</h1>
              <p className="page-sub">
                Всего задач: {stats.total} · В работе: {stats.inProgress} · Срочных: {urgentCount}
              </p>
              <div className="sync-row">
                <SyncStatus sync={sync} />
                <button type="button" className="link-btn" onClick={() => setShowSync(true)}>
                  Синхронизация
                </button>
              </div>
            </div>
            <div className="header-actions">
              <button type="button" className="btn btn-secondary" onClick={handleResetDemo}>
                Сбросить демо
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setShowCreate(true)}>
                <PlusIcon size={18} />
                Добавить задание
              </button>
            </div>
          </header>

          {view === "tasks" ? (
            <>
              <StatsStrip
                stats={stats}
                activeUrgency={urgencyFilter}
                onSelectUrgency={setUrgencyFilter}
              />

              <div className="toolbar">
                <div className="search-box">
                  <SearchIcon size={16} />
                  <input
                    aria-label="Поиск по заданиям"
                    placeholder="Поиск по заданиям…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>

                <select
                  aria-label="Фильтр по статусу"
                  className="select-filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="ALL">Все статусы</option>
                  <StatusOptions />
                </select>
              </div>

              <div className="chips-row">
                <button
                  type="button"
                  className={`chip ${activeSubject === "ALL" ? "active" : ""}`}
                  onClick={() => setSubjectFilter("ALL")}
                >
                  Все предметы
                </button>
                {subjects.map((subj) => (
                  <button
                    type="button"
                    key={subj}
                    className={`chip ${activeSubject === subj ? "active" : ""}`}
                    onClick={() => setSubjectFilter(activeSubject === subj ? "ALL" : subj)}
                  >
                    <span className="dot" style={{ background: getSubjectColor(subj) }} />
                    {subj}
                  </button>
                ))}
              </div>

              <TaskList
                groups={groups}
                now={now}
                hasTasks={tasks.length > 0}
                onToggleDone={toggleDone}
                onStatusChange={setStatus}
                onOpenDetail={setDetailTask}
                onResetFilters={resetFilters}
                onCreate={() => setShowCreate(true)}
              />
            </>
          ) : (
            <SubjectsView
              tasks={tasks}
              now={now}
              onSelectSubject={(subj) => {
                setSubjectFilter(subj);
                setView("tasks");
              }}
            />
          )}
        </div>
      </main>

      {(showCreate || editingTask) && (
        <TaskFormModal
          initialTask={editingTask}
          onClose={() => {
            setShowCreate(false);
            setEditingTask(null);
          }}
          onSave={(payload) => {
            if (editingTask) {
              updateTask(editingTask.id, payload);
            } else {
              addTask(payload);
            }
            setShowCreate(false);
            setEditingTask(null);
          }}
        />
      )}

      {detailTask && (
        <TaskDetailModal
          task={tasks.find((t) => t.id === detailTask.id) || detailTask}
          now={now}
          onClose={() => setDetailTask(null)}
          onEdit={(t) => {
            setDetailTask(null);
            setEditingTask(t);
          }}
          onDelete={deleteTask}
          onToggleDone={toggleDone}
        />
      )}

      {showTg && (
        <TelegramModal
          telegram={telegram}
          onSave={setTelegram}
          onClose={() => setShowTg(false)}
        />
      )}

      {showSync && (
        <SyncModal
          syncCode={syncCode}
          sync={sync}
          onChangeCode={async (code) => {
            const error = await switchCode(code);
            if (!error) resetFilters();
            return error;
          }}
          onClose={() => setShowSync(false)}
        />
      )}
    </div>
  );
}
