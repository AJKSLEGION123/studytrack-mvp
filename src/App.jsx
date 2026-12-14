import { useMemo, useState } from "react";
import { computeStats, filterAndGroupTasks, STATUS_LABELS, TASK_STATUS } from "./domain/planner.js";
import { SUBJECT_COLORS } from "./data/demoTasks.js";
import { useTasks } from "./hooks/useTasks.js";
import { PlusIcon, SearchIcon } from "./components/Icons.jsx";
import { Sidebar } from "./components/Sidebar.jsx";
import { StatsStrip } from "./components/StatsStrip.jsx";
import { TaskList } from "./components/TaskList.jsx";
import { TaskFormModal } from "./components/TaskFormModal.jsx";
import { TaskDetailModal } from "./components/TaskDetailModal.jsx";
import { TelegramModal } from "./components/TelegramModal.jsx";
import { SubjectsView } from "./components/SubjectsView.jsx";

export function App() {
  const {
    tasks,
    telegram,
    setTelegram,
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

  const stats = useMemo(() => computeStats(tasks), [tasks]);
  const subjects = useMemo(() => [...new Set(tasks.map((t) => t.subject))], [tasks]);

  const groups = useMemo(
    () =>
      filterAndGroupTasks(tasks, {
        subject: subjectFilter,
        status: statusFilter,
        urgency: urgencyFilter,
        query,
      }),
    [tasks, subjectFilter, statusFilter, urgencyFilter, query]
  );

  function resetFilters() {
    setSubjectFilter("ALL");
    setStatusFilter("ALL");
    setUrgencyFilter("ALL");
    setQuery("");
  }

  return (
    <div className="app-shell">
      <Sidebar
        activeView={view}
        onNavigate={setView}
        urgentCount={stats.overdue + stats.today}
        telegram={telegram}
        onOpenTelegram={() => setShowTg(true)}
      />

      <main className="main-area">
        <div className="container">
          <header className="page-header">
            <div>
              <h1>{view === "tasks" ? "Мои дедлайны" : "Сводка по предметам"}</h1>
              <p className="page-sub">
                Всего задач: {stats.total} · В работе: {stats.inProgress} · Срочных: {stats.overdue + stats.today}
              </p>
            </div>
            <div className="header-actions">
              <button type="button" className="btn btn-secondary" onClick={resetDemo}>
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
                    placeholder="Поиск по названию, предмету или заметке..."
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
                  <option value={TASK_STATUS.TODO}>{STATUS_LABELS[TASK_STATUS.TODO]}</option>
                  <option value={TASK_STATUS.IN_PROGRESS}>{STATUS_LABELS[TASK_STATUS.IN_PROGRESS]}</option>
                  <option value={TASK_STATUS.DONE}>{STATUS_LABELS[TASK_STATUS.DONE]}</option>
                </select>
              </div>

              <div className="chips-row">
                <button
                  type="button"
                  className={`chip ${subjectFilter === "ALL" ? "active" : ""}`}
                  onClick={() => setSubjectFilter("ALL")}
                >
                  Все предметы
                </button>
                {subjects.map((subj) => (
                  <button
                    type="button"
                    key={subj}
                    className={`chip ${subjectFilter === subj ? "active" : ""}`}
                    onClick={() => setSubjectFilter(subjectFilter === subj ? "ALL" : subj)}
                  >
                    <span
                      className="dot"
                      style={{ background: SUBJECT_COLORS[subj] || "#5F6773" }}
                    />
                    {subj}
                  </button>
                ))}
              </div>

              <TaskList
                groups={groups}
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
          onClose={() => setDetailTask(null)}
          onEdit={(t) => {
            setDetailTask(null);
            setEditingTask(t);
          }}
          onDelete={deleteTask}
          onStatusChange={setStatus}
        />
      )}

      {showTg && (
        <TelegramModal
          telegram={telegram}
          onSave={setTelegram}
          onClose={() => setShowTg(false)}
        />
      )}
    </div>
  );
}
