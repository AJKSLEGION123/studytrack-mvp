import { useEffect, useState } from "react";
import { createDemoTasks } from "../data/demoTasks.js";
import { TASK_STATUS } from "../domain/planner.js";
import { createSyncCode, isValidSyncCode } from "../domain/syncCode.js";
import { normalizeTaskPayload, restoreStoredTasks } from "../domain/validation.js";
import { readJsonStorage, writeJsonStorage } from "../utils/storage.js";
import { useServerSync } from "./useServerSync.js";

const STORAGE_KEY = "studytrack_mvp_tasks_v1";
const TG_KEY = "studytrack_mvp_tg_v1";
const SYNC_CODE_KEY = "studytrack_mvp_sync_code_v1";
const DEFAULT_TG = { connected: false, handle: "@pavel_student", leadHours: 24 };

export function useTasks() {
  const [tasks, setTasks] = useState(() =>
    restoreStoredTasks(readJsonStorage(STORAGE_KEY, null), createDemoTasks)
  );

  const [telegram, setTelegram] = useState(() => ({
    ...DEFAULT_TG,
    ...readJsonStorage(TG_KEY, {}, (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v)),
  }));

  const [syncCode, setSyncCode] = useState(
    () => readJsonStorage(SYNC_CODE_KEY, null, isValidSyncCode) || createSyncCode()
  );

  const { sync, markChanged, switchCode } = useServerSync(tasks, setTasks, syncCode, setSyncCode);

  useEffect(() => {
    writeJsonStorage(STORAGE_KEY, tasks);
  }, [tasks]);

  useEffect(() => {
    writeJsonStorage(SYNC_CODE_KEY, syncCode);
  }, [syncCode]);

  useEffect(() => {
    writeJsonStorage(TG_KEY, telegram);
  }, [telegram]);

  function changeTasks(update) {
    setTasks(update);
    markChanged();
  }

  function addTask(payload) {
    const item = {
      id: `st-${Date.now()}`,
      ...normalizeTaskPayload(payload),
      status: TASK_STATUS.TODO,
    };
    changeTasks((prev) => [item, ...prev]);
  }

  function updateTask(id, payload) {
    const normalized = normalizeTaskPayload(payload);
    changeTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...normalized } : t))
    );
  }

  function setStatus(id, status) {
    changeTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
  }

  function toggleDone(id) {
    changeTasks((prev) =>
      prev.map((t) =>
        t.id === id
          ? { ...t, status: t.status === TASK_STATUS.DONE ? TASK_STATUS.TODO : TASK_STATUS.DONE }
          : t
      )
    );
  }

  function deleteTask(id) {
    changeTasks((prev) => prev.filter((t) => t.id !== id));
  }

  function resetDemo() {
    changeTasks(createDemoTasks());
  }

  return {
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
  };
}
