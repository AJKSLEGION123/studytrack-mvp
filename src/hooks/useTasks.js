import { useEffect, useState } from "react";
import { createDemoTasks } from "../data/demoTasks.js";
import { TASK_STATUS } from "../domain/planner.js";

const STORAGE_KEY = "studytrack_mvp_tasks_v1";
const TG_KEY = "studytrack_mvp_tg_v1";

export function useTasks() {
  const [tasks, setTasks] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Fallback to demo tasks if local storage data is corrupted
    }
    return createDemoTasks();
  });

  const [telegram, setTelegram] = useState(() => {
    try {
      const raw = localStorage.getItem(TG_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // Ignore parse errors
    }
    return { connected: false, handle: "@pavel_student", leadHours: 24 };
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      // Ignore quota errors
    }
  }, [tasks]);

  useEffect(() => {
    try {
      localStorage.setItem(TG_KEY, JSON.stringify(telegram));
    } catch {
      // Ignore quota errors
    }
  }, [telegram]);

  function addTask(payload) {
    const item = {
      id: `st-${Date.now()}`,
      title: payload.title.trim(),
      subject: payload.subject.trim(),
      deadline: payload.deadline,
      estimatedHours: Number(payload.estimatedHours),
      status: payload.status || TASK_STATUS.TODO,
      url: (payload.url || "").trim(),
      notes: (payload.notes || "").trim(),
      remindInTg: Boolean(payload.remindInTg),
    };
    setTasks((prev) => [item, ...prev]);
    return item;
  }

  function updateTask(id, payload) {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id
          ? {
              ...t,
              title: payload.title.trim(),
              subject: payload.subject.trim(),
              deadline: payload.deadline,
              estimatedHours: Number(payload.estimatedHours),
              url: (payload.url || "").trim(),
              notes: (payload.notes || "").trim(),
              remindInTg: Boolean(payload.remindInTg),
            }
          : t
      )
    );
  }

  function setStatus(id, status) {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
  }

  function toggleDone(id) {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id
          ? { ...t, status: t.status === TASK_STATUS.DONE ? TASK_STATUS.TODO : TASK_STATUS.DONE }
          : t
      )
    );
  }

  function deleteTask(id) {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }

  function resetDemo() {
    setTasks(createDemoTasks());
  }

  return {
    tasks,
    telegram,
    setTelegram,
    addTask,
    updateTask,
    setStatus,
    toggleDone,
    deleteTask,
    resetDemo,
  };
}
