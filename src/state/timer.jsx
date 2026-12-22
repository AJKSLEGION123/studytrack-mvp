import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { isDone, TASK_STATUS } from "../domain/planner.js";
import { readJsonStorage, removeStorage, writeJsonStorage } from "../utils/storage.js";
import { usePlanner } from "./planner.jsx";
import { useToast } from "./toasts.jsx";

const TIMER_KEY = "studytrack_timer_v1";
/** Забытый на ночь таймер не должен записать 14 часов работы. */
const MAX_MINUTES = 240;
const TimerContext = createContext(null);

const isTimer = (value) => typeof value?.taskId === "string" && Number.isFinite(value.startedAt);
const readTimer = () => readJsonStorage(TIMER_KEY, null, isTimer);

/** Таймер один на все вкладки: он лежит в localStorage, а останавливает его та вкладка, которая успела первой. */
export function TimerProvider({ children }) {
  const { tasks, logTime, setStatus } = usePlanner();
  const showToast = useToast();
  const [timer, setTimer] = useState(readTimer);
  const task = timer && tasks.find((item) => item.id === timer.taskId);

  useEffect(() => {
    const follow = (event) => {
      if (event.key === TIMER_KEY || event.key === null) setTimer(readTimer());
    };
    window.addEventListener("storage", follow);
    return () => window.removeEventListener("storage", follow);
  }, []);

  const stop = useCallback(() => {
    const isStoppedElsewhere = !timer?.isUnsaved && readTimer()?.startedAt !== timer?.startedAt;
    if (!isStoppedElsewhere) removeStorage(TIMER_KEY);
    setTimer(isStoppedElsewhere ? readTimer() : null);
    if (isStoppedElsewhere || !task) return;

    const end = Math.min(Date.now(), task.completedAt ? Date.parse(task.completedAt) : Infinity);
    const minutes = Math.min(Math.round((end - timer.startedAt) / 60_000), MAX_MINUTES);
    if (minutes < 1) {
      if (!isDone(task)) showToast("Прошло меньше минуты, время не записано.");
      return;
    }
    logTime(task.id, minutes);
    const note = minutes === MAX_MINUTES ? " Это предел одной записи: таймер, похоже, забыли выключить." : "";
    showToast(`Записано ${minutes} мин: ${task.title}.${note}`, { label: "Отменить", run: () => logTime(task.id, -minutes) });
  }, [timer, task, logTime, showToast]);

  // Работу сдали, хоть здесь, хоть на другом устройстве: считать больше нечего.
  useEffect(() => {
    if (task && isDone(task)) stop();
  }, [task, stop]);

  const value = useMemo(
    () => ({
      task,
      startedAt: timer?.startedAt,
      stop,
      start(taskId) {
        if (task) stop();
        if (tasks.find((item) => item.id === taskId).status === TASK_STATUS.TODO) setStatus(taskId, TASK_STATUS.IN_PROGRESS);
        const next = { taskId, startedAt: Date.now() };
        const isSaved = writeJsonStorage(TIMER_KEY, next);
        setTimer(isSaved ? next : { ...next, isUnsaved: true });
      },
    }),
    [timer, task, tasks, stop, setStatus]
  );

  return <TimerContext value={value}>{children}</TimerContext>;
}

export const useTimer = () => useContext(TimerContext);
